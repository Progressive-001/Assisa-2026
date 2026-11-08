// Getting an uploaded form ready to send. Its pages become images: photos made smaller (a phone
// photo can be 5 MB; a page reads just as well at 1600 pixels), and a PDF's pages drawn as images
// here in the browser. Those images are what Assisa reads and what the customer sees, so every box
// she finds is exactly where it is on the page. A Word document has no pages to show: it is sent as
// it is and read as text. Nothing is kept in the browser.
import type { Prepared } from './formsApi'

/** The files together (the server allows a little more). */
export const MAX_BYTES = 3_100_000
/** One page: small enough to keep. */
const MAX_PAGE = 850_000
const LONG_EDGE = 1600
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

/** A canvas as a JPEG page, smaller in quality until it fits. */
async function pageOf(canvas: HTMLCanvasElement, name: string): Promise<Prepared> {
  let blob: Blob | null = null
  for (const quality of [0.82, 0.7, 0.58, 0.46]) {
    blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', quality))
    if (blob && blob.size <= MAX_PAGE) break
  }
  if (!blob) throw new Error('The page could not be prepared')
  return { name, type: 'image/jpeg', data: base64(await blob.arrayBuffer()), w: canvas.width, h: canvas.height }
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

async function photoPage(file: File): Promise<Prepared> {
  const image = await createImageBitmap(file)
  const { canvas, g } = canvasFor(image.width, image.height)
  g.drawImage(image, 0, 0, canvas.width, canvas.height)
  image.close()
  return pageOf(canvas, file.name)
}

/** Each page of a PDF, drawn as an image (pdf.js is loaded only when a PDF is chosen). */
async function pdfPages(file: File): Promise<Prepared[] | string> {
  const pdfjs = await import('pdfjs-dist')
  pdfjs.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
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
    await page.render({ canvas, viewport: page.getViewport({ scale: 3 * scale }), background: '#ffffff' }).promise
    pages.push(await pageOf(canvas, `${file.name.replace(/\.pdf$/i, '')} page ${n}.jpg`))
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
  try {
    if (documents[0]?.type === DOCX) {
      const doc = documents[0]
      files = [{ name: doc.name, type: DOCX, data: base64(await doc.arrayBuffer()) }]
    } else if (documents[0]) {
      const pages = await pdfPages(documents[0])
      if (typeof pages === 'string') return { ok: false, error: pages }
      files = pages
    } else {
      files = []
      for (const photo of photos) files.push(await photoPage(photo))
    }
  } catch {
    return { ok: false, error: 'This file couldn’t be opened. Is it a blank form, and not protected by a password?' }
  }
  const total = files.reduce((n, f) => n + (f.data.length * 3) / 4, 0)
  if (total > MAX_BYTES) return { ok: false, error: 'The form is too large. Try fewer pages at a time.' }
  return { ok: true, files }
}
