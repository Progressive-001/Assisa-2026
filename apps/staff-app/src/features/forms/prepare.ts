// Getting an uploaded form ready to send. Its pages become images: photos made smaller (a phone
// photo can be 5 MB), and a PDF's pages drawn as images here in the browser, 2400 pixels tall: sharp
// enough to print, about 200 dots an inch on A4. Those images are what Assisa reads and what the customer sees, so every box
// she finds is exactly where it is on the page. A Word document has no pages to show: it is sent as
// it is and read as text. Nothing is kept in the browser.
//
// Each page also goes with its layout: every place on it made to be written in (lines, boxes, letter
// cells, tick squares), found here in its pixels, and for a PDF where each printed word is. The server
// uses them to put each answer exactly in its spot (layout.ts).
import type { Prepared } from './formsApi'
import { findBlocks, findSpots, type Word } from './layout'

/** The files together (the server allows a little more). */
export const MAX_BYTES = 3_100_000
/** The whole request, as sent (the server takes 4.4 MB). */
const MAX_REQUEST = 4_300_000
/** One page: small enough to keep (it is saved as text, a third larger, and Upstash takes 1 MB at a time). */
const MAX_PAGE = 700_000
const LONG_EDGE = 2400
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
  for (let tries = 0; tries < 4; tries++) {
    for (const quality of [0.86, 0.76, 0.66]) {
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

async function photoPage(file: File, ocr: Ocr): Promise<Prepared> {
  const image = await createImageBitmap(file)
  const { canvas, g } = canvasFor(image.width, image.height)
  g.drawImage(image, 0, 0, canvas.width, canvas.height)
  image.close()
  return { ...(await pageOf(canvas, file.name)), layout: { spots: spotsOf(canvas), words: await ocr.read(canvas) } }
}

/** Reading the printed words off a page's image, here in the browser (Tesseract): for a photo, or a
 *  PDF whose words are drawn as shapes. Loaded only when needed. Without it, there are no words, and
 *  the boxes Assisa found are moved onto the nearest spot instead. */
type Ocr = { read: (canvas: HTMLCanvasElement) => Promise<Word[]>; end: () => Promise<void> }
function ocrReader(): Ocr {
  let worker: Promise<import('tesseract.js').Worker | undefined> | undefined
  // A form is mostly short labels scattered over the page, not paragraphs: the page is read as
  // sparse text; a tab's words, as one block.
  let psm: typeof import('tesseract.js').PSM | undefined
  const start = async () => {
    const t = await import('tesseract.js')
    psm = t.PSM
    return t.createWorker('eng')
  }
  const ready = () => (worker ??= start().catch(() => undefined))
  return {
    async read(canvas) {
      const w = await ready()
      if (!w) return []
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
      try {
        // Light words on a coloured tab or bar first: read with the colours turned around, at twice the size.
        const blocks = findBlocks(canvas.getContext('2d')!.getImageData(0, 0, W, H))
        await w.setParameters({ tessedit_pageseg_mode: psm!.SINGLE_BLOCK })
        for (const b of blocks) {
          const crop = document.createElement('canvas')
          crop.width = b.w * 2
          crop.height = b.h * 2
          const g = crop.getContext('2d')!
          g.filter = 'invert(1) grayscale(1)'
          g.drawImage(canvas, b.x, b.y, b.w, b.h, 0, 0, crop.width, crop.height)
          keep((await w.recognize(crop)).data.words, b.x, b.y, 2)
        }
        // Then the rest of the page (what it reads on a tab is noise: the tab's words are in).
        await w.setParameters({ tessedit_pageseg_mode: psm!.SPARSE_TEXT })
        const onTab = (f: Found) => blocks.some((b) => (f.bbox.x0 + f.bbox.x1) / 2 > b.x && (f.bbox.x0 + f.bbox.x1) / 2 < b.x + b.w && (f.bbox.y0 + f.bbox.y1) / 2 > b.y && (f.bbox.y0 + f.bbox.y1) / 2 < b.y + b.h)
        keep((await w.recognize(canvas)).data.words.filter((f) => !onTab(f)))
      } catch {
        // Whatever was read so far.
      }
      return out.slice(0, 900)
    },
    async end() {
      const w = worker && (await worker)
      await w?.terminate().catch(() => {})
    },
  }
}

/** The places to write on a page drawn on a canvas. */
const spotsOf = (canvas: HTMLCanvasElement) => findSpots(canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height))

/** Where each printed word of a PDF page is, as fractions of the page. */
async function wordsOf(page: import('pdfjs-dist').PDFPageProxy, viewport: import('pdfjs-dist').PageViewport): Promise<Word[]> {
  const content = await page.getTextContent()
  const out: Word[] = []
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
    // Dots printed as a line to write on ("DATE: …………") aren't words: each run of words keeps its
    // own share of the width, so the label ends where its words end.
    const str = item.str
    for (const m of str.matchAll(/[^.…_]+|[.…_]{1,2}/g)) {
      const text = m[0].trim()
      if (!text || !/[\p{L}\p{N}]/u.test(text)) continue
      const from = m.index / str.length
      const to = (m.index + m[0].length) / str.length
      out.push({ text: text.slice(0, 160), box: { x: x + w * from, y, w: w * (to - from), h } })
    }
  }
  return out.slice(0, 900)
}

/** Each page of a PDF, drawn as an image (pdf.js is loaded only when a PDF is chosen). */
async function pdfPages(file: File, ocr: Ocr): Promise<Prepared[] | string> {
  let pdfjs: typeof import('pdfjs-dist')
  try {
    pdfjs = await import('pdfjs-dist')
    pdfjs.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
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
  const pages: Prepared[] = []
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n)
    const base = page.getViewport({ scale: 1 })
    const { canvas, scale } = canvasFor(base.width * 3, base.height * 3)
    const viewport = page.getViewport({ scale: 3 * scale })
    await page.render({ canvas, viewport, background: '#ffffff' }).promise
    // The PDF's own words; if it has (almost) none, its words are drawn: read them off the image.
    let words = await wordsOf(page, viewport)
    if (words.length < 5) words = await ocr.read(canvas)
    const layout = { spots: spotsOf(canvas), words }
    pages.push({ ...(await pageOf(canvas,`${file.name.replace(/\.pdf$/i, '')} page ${n}.jpg`)), layout })
  }
  await task.destroy()
  return pages
}

type Ready = { ok: true; files: Prepared[] } | { ok: false; error: string }

/** The chosen files, ready to send, or what's wrong with them (in plain words). */
export async function prepare(chosen: File[]): Promise<Ready> {
  if (!chosen.length) return { ok: false, error: 'Choose the blank form to upload.' }
  if (chosen.some((f) => f.type === 'application/msword' || /\.doc$/i.test(f.name))) return { ok: false, error: 'This is an older Word file. Please save it as .docx or PDF in Word, then upload it.' }
  const documents = chosen.filter((f) => f.type === PDF || f.type === DOCX)
  const photos = chosen.filter((f) => PHOTOS.includes(f.type))
  if (documents.length + photos.length !== chosen.length) return { ok: false, error: 'Upload a PDF, a Word document (.docx), or photos (JPEG, PNG or WEBP) of the blank form.' }
  if (documents.length > 1 || (documents.length && photos.length)) return { ok: false, error: 'Upload one PDF or Word document, or photos of the pages, not both.' }
  if (photos.length > MAX_PAGES) return { ok: false, error: `Upload at most ${MAX_PAGES} photos, one for each page.` }

  let files: Prepared[]
  const ocr = ocrReader()
  try {
    if (documents[0]?.type === DOCX) {
      const doc = documents[0]
      files = [{ name: doc.name, type: DOCX, data: base64(await doc.arrayBuffer()) }]
    } else if (documents[0]) {
      const pages = await pdfPages(documents[0], ocr)
      if (typeof pages === 'string') return { ok: false, error: pages }
      files = pages
    } else {
      files = []
      for (const photo of photos) files.push(await photoPage(photo, ocr))
    }
  } catch {
    return { ok: false, error: 'This file couldn’t be opened. Is it a blank form, and not protected by a password?' }
  } finally {
    await ocr.end()
  }
  const total = files.reduce((n, f) => n + (f.data.length * 3) / 4, 0)
  // The layouts go too: never so much that the whole request is too large for the server.
  const layouts = files.reduce((n, f) => n + (f.layout ? JSON.stringify(f.layout).length : 0), 0)
  if (total > MAX_BYTES || total * (4 / 3) + layouts > MAX_REQUEST) return { ok: false, error: 'The form is too large. Try fewer pages at a time.' }
  return { ok: true, files }
}
