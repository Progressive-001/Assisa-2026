// Getting an uploaded form ready to send. Its pages become images: photos made smaller (a phone
// photo can be 5 MB), and a PDF's pages drawn as images here in the browser, 2400 pixels tall to find
// the lines and boxes, kept 2000 tall: sharp enough to print, about 170 dots an inch on A4. Those
// images are what Assisa reads and what the customer sees, so every box
// she finds is exactly where it is on the page. A Word document has no pages to show: it is sent as
// it is and read as text. Nothing is kept in the browser.
//
// Each page also goes with its layout: every place on it made to be written in (lines, boxes, letter
// cells, tick squares), found here in its pixels, and for a PDF where each printed word is. The server
// uses them to put each answer exactly in its spot (layout.ts).
import type { Prepared } from './formsApi'
import type { Box } from '../../types'
import { findBlocks, findSpots, leaderSpots, type Layout, type Rule, type Word } from './layout'
import { rulesFrom, shapesFrom, tidyWords } from './drawn'

/** The files together (the server allows a little more). */
export const MAX_BYTES = 3_100_000
/** The whole request, as sent (the server takes 4.4 MB). */
const MAX_REQUEST = 4_300_000
/** One page: small enough to keep (it is saved as text, a third larger, and Upstash takes 1 MB at a time). */
const MAX_PAGE = 700_000
const LONG_EDGE = 2400
/** The page as kept and shown: smaller than LONG_EDGE, which is for finding the lines and boxes. */
const KEPT_EDGE = 2000
const MAX_PAGES = 6
const PDF = 'application/pdf'
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
const PHOTOS = ['image/jpeg', 'image/png', 'image/webp']
export const ACCEPT = '.pdf,.docx,.doc,image/jpeg,image/png,image/webp'

const base64 = (buffer: ArrayBuffer) => {
  const bytes = new Uint8Array(buffer)
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(binary)
}

const jpeg = (canvas: HTMLCanvasElement, quality: number) => new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', quality))

/** A canvas as a JPEG page: lower in quality until it fits, and if it still doesn't, a little smaller. */
async function pageOf(canvas: HTMLCanvasElement, name: string): Promise<Prepared> {
  // Kept (and sent) a little smaller than it's drawn for finding the lines: still about 170 dots an
  // inch on A4, and on a slow connection it goes in half the time.
  if (Math.max(canvas.width, canvas.height) > KEPT_EDGE) {
    const scale = KEPT_EDGE / Math.max(canvas.width, canvas.height)
    const kept = document.createElement('canvas')
    kept.width = Math.round(canvas.width * scale)
    kept.height = Math.round(canvas.height * scale)
    const g = kept.getContext('2d')!
    g.imageSmoothingQuality = 'high'
    g.drawImage(canvas, 0, 0, kept.width, kept.height)
    canvas = kept
  }
  for (let tries = 0; tries < 4; tries++) {
    for (const quality of [0.8, 0.72, 0.64]) {
      const blob = await jpeg(canvas, quality)
      if (!blob) throw new Error('The page could not be prepared')
      if (blob.size <= MAX_PAGE) return { name, type: 'image/jpeg', data: base64(await blob.arrayBuffer()), w: canvas.width, h: canvas.height }
    }
    const smaller = document.createElement('canvas')
    smaller.width = Math.round(canvas.width * 0.8)
    smaller.height = Math.round(canvas.height * 0.8)
    smaller.getContext('2d')!.drawImage(canvas, 0, 0, smaller.width, smaller.height)
    canvas = smaller
  }
  throw new Error('The page is too detailed to keep')
}

/** A blank canvas of the page's size (at most LONG_EDGE on its longer side), on white. */
function canvasFor(width: number, height: number) {
  const scale = Math.min(1, LONG_EDGE / Math.max(width, height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(width * scale)
  canvas.height = Math.round(height * scale)
  const g = canvas.getContext('2d')!
  g.fillStyle = '#fff'
  g.fillRect(0, 0, canvas.width, canvas.height)
  return { canvas, g, scale }
}

/** A page ready to send at once, and the work of finding its layout, done while Assisa reads it. */
type Drawn = { page: Prepared; preview: string; layout: () => Promise<Layout> }

/** A small, softened picture of the page to show while it is read: cheap for the screen to draw. */
function previewOf(canvas: HTMLCanvasElement) {
  const small = document.createElement('canvas')
  small.width = 480
  small.height = Math.round((canvas.height / canvas.width) * 480)
  const g = small.getContext('2d')!
  g.filter = 'blur(1px) saturate(0.55)'
  g.drawImage(canvas, 0, 0, small.width, small.height)
  return small.toDataURL('image/jpeg', 0.75)
}

async function photoPage(file: File, ocr: Ocr): Promise<Drawn> {
  const image = await createImageBitmap(file)
  const { canvas, g } = canvasFor(image.width, image.height)
  g.drawImage(image, 0, 0, canvas.width, canvas.height)
  image.close()
  const preview = previewOf(canvas)
  return { page: { ...(await pageOf(canvas, file.name)), preview }, preview, layout: async () => ({ spots: spotsOf(canvas), words: await ocr.read(canvas) }) }
}

/** Reading the printed words off a page's image, here in the browser (Tesseract): for a photo, or a
 *  PDF whose words are drawn as shapes. Loaded only when needed. Without it, there are no words, and
 *  the boxes Assisa found are moved onto the nearest spot instead. */
type Ocr = { read: (canvas: HTMLCanvasElement) => Promise<Word[]>; warm: () => void; end: () => Promise<void> }

// The PDF opener: small, and needed first (the page is shown as soon as it's open). The upload box
// fetches it when it opens, before a form is chosen.
type PdfJs = typeof import('pdfjs-dist')
let pdfJs: Promise<PdfJs> | undefined
async function loadPdfJs(): Promise<PdfJs> {
  const pdfjs = await import('pdfjs-dist')
  const worker = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
  pdfjs.GlobalWorkerOptions.workerSrc = worker
  // Fetched now, so it's in the browser's cache when the PDF is opened.
  await fetch(worker).catch(() => {})
  return pdfjs
}
export function warmUp() {
  window.clearTimeout(closing)
  pdfJs ??= loadPdfJs().catch((e) => {
    pdfJs = undefined
    throw e
  })
  pdfJs.catch(() => {})
}

// The page readers (Tesseract, about 4 MB the first time, then kept by the browser), started only when
// a page needs reading. Two, so a page's tabs and the rest of it are read at the same time; the second
// starts once the first is ready, so its files come from the browser's cache, never fetched twice. A
// form is mostly short labels scattered over the page: the page is read as sparse text; a tab, as one block.
type Worker = import('tesseract.js').Worker
type Readers = { page: Promise<Worker | undefined>; tabs: Promise<Worker | undefined> }
let readers: Readers | undefined
function startReaders(): Readers {
  const lib = import('tesseract.js')
  const make = async (mode: 'page' | 'tabs') => {
    const t = await lib
    const w = await t.createWorker('eng')
    await w.setParameters({ tessedit_pageseg_mode: mode === 'page' ? t.PSM.SPARSE_TEXT : t.PSM.SINGLE_BLOCK })
    return w
  }
  const page = make('page').catch(() => undefined)
  const tabs = page.then((first) => (first ? make('tabs') : undefined)).catch(() => undefined)
  return { page, tabs }
}
const warmReaders = () => {
  window.clearTimeout(closing)
  return (readers ??= startReaders())
}
/** Close the readers (the upload box does this when it closes), unless it opens again at once. */
let closing: number | undefined
export function closeReader() {
  window.clearTimeout(closing)
  closing = window.setTimeout(async () => {
    const open = readers
    readers = undefined
    if (!open) return
    const [page, tabs] = await Promise.all([open.page, open.tabs])
    await Promise.all([page?.terminate().catch(() => {}), tabs?.terminate().catch(() => {})])
  }, 2000)
}

function ocrReader(): Ocr {
  return {
    warm: () => void warmReaders(),
    // The readers stay open for the next form; the upload box closes them.
    end: async () => {},
    async read(canvas) {
      const ready = warmReaders()
      const page = await ready.page
      if (!page) return []
      const r = { page, tabs: { recognize: async (c: HTMLCanvasElement) => ((await ready.tabs) ?? page).recognize(c) } }
      const W = canvas.width
      const H = canvas.height
      const out: Word[] = []
      type Found = { text: string; confidence: number; bbox: { x0: number; y0: number; x1: number; y1: number } }
      // Words found on an image of part of the page (at `scale`, from `x`, `y`), as fractions of the page.
      const keep = (found: Found[], x = 0, y = 0, scale = 1) => {
        for (const f of found) {
          if (f.confidence < 40 || !/[\p{L}\p{N}]/u.test(f.text)) continue
          const box = { x: (x + f.bbox.x0 / scale) / W, y: (y + f.bbox.y0 / scale) / H, w: (f.bbox.x1 - f.bbox.x0) / scale / W, h: (f.bbox.y1 - f.bbox.y0) / scale / H }
          const mid = { x: box.x + box.w / 2, y: box.y + box.h / 2 }
          if (out.some((o) => mid.x > o.box.x && mid.x < o.box.x + o.box.w && mid.y > o.box.y && mid.y < o.box.y + o.box.h)) continue
          out.push({ text: f.text.slice(0, 160), box })
        }
      }
      // Light words on a coloured tab or bar: read with the colours turned around, at twice the size.
      const blocks = findBlocks(canvas.getContext('2d')!.getImageData(0, 0, W, H))
      const onTabs = (async () => {
        const read: { found: Found[]; b: (typeof blocks)[number] }[] = []
        for (const b of blocks) {
          const crop = document.createElement('canvas')
          crop.width = b.w * 2
          crop.height = b.h * 2
          const g = crop.getContext('2d')!
          g.filter = 'invert(1) grayscale(1)'
          g.drawImage(canvas, b.x, b.y, b.w, b.h, 0, 0, crop.width, crop.height)
          read.push({ found: (await r.tabs.recognize(crop)).data.words, b })
        }
        return read
      })().catch(() => [])
      // The rest of the page, at the same time.
      const onPage = r.page.recognize(canvas).then((got) => got.data.words as Found[], () => [] as Found[])
      // The tabs' words first; what the page reader saw on a tab is noise.
      for (const { found, b } of await onTabs) keep(found, b.x, b.y, 2)
      const onTab = (f: Found) => blocks.some((b) => (f.bbox.x0 + f.bbox.x1) / 2 > b.x && (f.bbox.x0 + f.bbox.x1) / 2 < b.x + b.w && (f.bbox.y0 + f.bbox.y1) / 2 > b.y && (f.bbox.y0 + f.bbox.y1) / 2 < b.y + b.h)
      keep((await onPage).filter((f) => !onTab(f)))
      return out.slice(0, 900)
    },
  }
}

/** The places to write on a page drawn on a canvas. */
const pixelsOf = (canvas: HTMLCanvasElement) => canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height)
const spotsOf = (canvas: HTMLCanvasElement) => findSpots(pixelsOf(canvas))

/** Where each printed word of a PDF page is, as fractions of the page. */
async function wordsOf(page: import('pdfjs-dist').PDFPageProxy, viewport: import('pdfjs-dist').PageViewport): Promise<{ words: Word[]; runs: (Box & { dots: boolean })[] }> {
  const content = await page.getTextContent()
  const out: Word[] = []
  const runs: (Box & { dots: boolean })[] = []
  // How far along an item's text a piece starts, by the width of its letters (a dot is far narrower
  // than a capital), not by counting them.
  const ruler = document.createElement('canvas').getContext('2d')!
  for (const item of content.items) {
    if (!('str' in item) || !item.str.trim()) continue
    const [, , c, d, e, f] = item.transform as number[]
    const tall = item.height || Math.hypot(c, d)
    const [x0, y0] = viewport.convertToViewportPoint(e, f) as number[]
    const [x1, y1] = viewport.convertToViewportPoint(e + item.width, f + tall) as number[]
    const x = Math.min(x0, x1) / viewport.width
    const y = Math.min(y0, y1) / viewport.height
    const w = Math.abs(x1 - x0) / viewport.width
    const h = Math.abs(y1 - y0) / viewport.height
    if (!(x >= 0 && y >= 0 && x < 1 && y < 1 && w > 0 && h > 0)) continue
    const str = item.str
    ruler.font = `100px ${content.styles[item.fontName]?.fontFamily ?? 'sans-serif'}`
    const whole = ruler.measureText(str).width || 1
    const at = (i: number) => (i <= 0 ? 0 : i >= str.length ? 1 : ruler.measureText(str.slice(0, i)).width / whole)
    // The dots themselves: a line to write on (leaderSpots in layout.ts). "…" counts as three.
    for (const m of str.matchAll(/[.…_](?:[.…_\s]*[.…_])?/g)) {
      if (m[0].replace(/\s/g, '').replace(/…/g, '...').length < 2) continue
      const from = at(m.index)
      const to = at(m.index + m[0].length)
      runs.push({ x: x + w * from, y, w: w * (to - from), h, dots: /[.…]/.test(m[0]) })
    }
    // Dots printed as a line to write on ("DATE: …………") aren't words: each run of words keeps its
    // own part of the width, so the label ends where its words end.
    for (const m of str.matchAll(/[^.…_]+|[.…_]{1,2}/g)) {
      const text = m[0].trim()
      if (!text || !/[\p{L}\p{N}]/u.test(text)) continue
      const from = at(m.index)
      const to = at(m.index + m[0].length)
      out.push({ text: text.slice(0, 160), box: { x: x + w * from, y, w: w * (to - from), h } })
    }
  }
  return { words: out.slice(0, 900), runs }
}

/** The lines and boxes a PDF page draws, from its drawing commands (drawn.ts). Needs the page open, so it is
 *  read while the file is; a page that won't be read has none, and the layout goes without. */
async function rulesOf(page: import('pdfjs-dist').PDFPageProxy, pdfjs: PdfJs): Promise<Rule[]> {
  try {
    const view = page.getViewport({ scale: 1 })
    const shapes = shapesFrom(await page.getOperatorList({ annotationMode: 0 }), pdfjs.OPS as unknown as Record<string, number>, (x, y) => view.convertToViewportPoint(x, y) as number[])
    return rulesFrom(shapes, { w: view.width, h: view.height })
  } catch {
    return []
  }
}

/** Each page of a PDF, drawn as an image (pdf.js is loaded when the upload box opens, or now). */
async function pdfPages(file: File, ocr: Ocr): Promise<Drawn[] | string> {
  let pdfjs: PdfJs
  try {
    warmUp()
    pdfjs = await pdfJs!
  } catch {
    // The PDF reader didn't load (a dropped connection, or a new version of the page). Not the file's fault.
    return 'Assisa couldn’t get ready to open PDFs. Please refresh the page and try again.'
  }
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) })
  const doc = await task.promise
  if (doc.numPages > MAX_PAGES) {
    await task.destroy()
    return `The PDF has ${doc.numPages} pages. Upload just the form (at most ${MAX_PAGES} pages).`
  }
  const pages: Drawn[] = []
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n)
    const base = page.getViewport({ scale: 1 })
    const { canvas, scale } = canvasFor(base.width * 3, base.height * 3)
    const viewport = page.getViewport({ scale: 3 * scale })
    await page.render({ canvas, viewport, background: '#ffffff' }).promise
    // The PDF's own words; if it has (almost) none, its words are drawn: read them off the image.
    const text = await wordsOf(page, viewport)
    const drawnWords = text.words.length < 5
    if (drawnWords) ocr.warm()
    // A typed page's drawn rules are read now, while the file is open (a scan has none to read).
    const rules = drawnWords ? [] : await rulesOf(page, pdfjs)
    const preview = previewOf(canvas)
    pages.push({
      page: { ...(await pageOf(canvas, `${file.name.replace(/\.pdf$/i, '')} page ${n}.jpg`)), preview },
      preview,
      layout: async () => {
        const pixels = pixelsOf(canvas)
        const spots = leaderSpots(text.runs, findSpots(pixels), pixels)
        // A typed page's words: as printed, ones with no ink on the page (under a banner) left out.
        return { spots, words: drawnWords ? await ocr.read(canvas) : tidyWords(text.words, pixels), ...(rules.length ? { rules } : {}) }
      },
    })
  }
  await task.destroy()
  return pages
}

/** Pages ready to send now; where the lines, boxes and words are on each, a little later (one for
 *  each page, null if it couldn't be found: the boxes then stay where Assisa saw them). */
type Ready = { ok: true; files: Prepared[]; layouts: Promise<(Layout | null)[]> } | { ok: false; error: string }

/** The chosen files, ready to send, or what's wrong with them (in plain words). `onPage` is told of
 *  the first page as soon as it is drawn, to show while the rest is done. */
export async function prepare(chosen: File[], onPage?: (image: string) => void): Promise<Ready> {
  if (!chosen.length) return { ok: false, error: 'Choose the blank form to upload.' }
  if (chosen.some((f) => f.type === 'application/msword' || /\.doc$/i.test(f.name))) return { ok: false, error: 'This is an older Word file. Please save it as .docx or PDF in Word, then upload it.' }
  const documents = chosen.filter((f) => f.type === PDF || f.type === DOCX)
  const photos = chosen.filter((f) => PHOTOS.includes(f.type))
  if (documents.length + photos.length !== chosen.length) return { ok: false, error: 'Upload a PDF, a Word document (.docx), or photos (JPEG, PNG or WEBP) of the blank form.' }
  if (documents.length > 1 || (documents.length && photos.length)) return { ok: false, error: 'Upload one PDF or Word document, or photos of the pages, not both.' }
  if (photos.length > MAX_PAGES) return { ok: false, error: `Upload at most ${MAX_PAGES} photos, one for each page.` }

  if (documents[0]?.type === DOCX) {
    const doc = documents[0]
    const data = base64(await doc.arrayBuffer())
    if ((data.length * 3) / 4 > MAX_BYTES) return { ok: false, error: 'The form is too large. Try fewer pages at a time.' }
    return { ok: true, files: [{ name: doc.name, type: DOCX, data }], layouts: Promise.resolve([]) }
  }
  let drawn: Drawn[]
  const ocr = ocrReader()
  try {
    if (documents[0]) {
      const pages = await pdfPages(documents[0], ocr)
      if (typeof pages === 'string') {
        await ocr.end()
        return { ok: false, error: pages }
      }
      drawn = pages
    } else {
      ocr.warm()
      drawn = []
      for (const photo of photos) drawn.push(await photoPage(photo, ocr))
    }
  } catch {
    await ocr.end()
    return { ok: false, error: 'This file couldn’t be opened. Is it a blank form, and not protected by a password?' }
  }
  const files = drawn.map((d) => d.page)
  const total = files.reduce((n, f) => n + (f.data.length * 3) / 4, 0)
  if (total > MAX_BYTES || total * (4 / 3) > MAX_REQUEST) {
    await ocr.end()
    return { ok: false, error: 'The form is too large. Try fewer pages at a time.' }
  }
  if (drawn[0]) onPage?.(drawn[0].preview)
  // Every page at once: one page's lines are found while another's words are being read.
  const layouts = Promise.all(drawn.map((d) => d.layout().catch(() => null))).finally(() => ocr.end())
  return { ok: true, files, layouts }
}
