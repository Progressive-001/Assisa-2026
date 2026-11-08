// Getting an uploaded form ready to send: a PDF or Word document as it is, photos of the pages made
// smaller first (a phone photo can be 5 MB; a page reads just as well at 2000 pixels), so the whole
// upload fits in one request. Nothing is kept in the browser.
import type { Prepared } from './formsApi'

/** The files together, after shrinking photos (the server allows a little more). */
export const MAX_BYTES = 3_100_000
const LONG_EDGE = 2000
const DOCUMENTS = ['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document']
const PHOTOS = ['image/jpeg', 'image/png', 'image/webp']
export const ACCEPT = '.pdf,.docx,.doc,image/jpeg,image/png,image/webp'

const base64 = (buffer: ArrayBuffer) => {
  const bytes = new Uint8Array(buffer)
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(binary)
}

/** A photo at most LONG_EDGE pixels on its longest side, as a JPEG. */
async function smaller(file: File): Promise<Blob> {
  const image = await createImageBitmap(file)
  const scale = Math.min(1, LONG_EDGE / Math.max(image.width, image.height))
  if (scale === 1 && file.type === 'image/jpeg' && file.size < 1_500_000) return file
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(image.width * scale)
  canvas.height = Math.round(image.height * scale)
  const g = canvas.getContext('2d')
  if (!g) return file
  g.fillStyle = '#fff'
  g.fillRect(0, 0, canvas.width, canvas.height)
  g.drawImage(image, 0, 0, canvas.width, canvas.height)
  image.close()
  return new Promise((done) => canvas.toBlob((b) => done(b ?? file), 'image/jpeg', 0.85))
}

type Ready = { ok: true; files: Prepared[] } | { ok: false; error: string }

/** The chosen files, ready to send, or what's wrong with them (in plain words). */
export async function prepare(chosen: File[]): Promise<Ready> {
  if (!chosen.length) return { ok: false, error: 'Choose the blank form to upload.' }
  if (chosen.some((f) => f.type === 'application/msword' || /\.doc$/i.test(f.name))) return { ok: false, error: 'This is an older Word file. Please save it as .docx or PDF in Word, then upload it.' }
  const documents = chosen.filter((f) => DOCUMENTS.includes(f.type))
  const photos = chosen.filter((f) => PHOTOS.includes(f.type))
  if (documents.length + photos.length !== chosen.length) return { ok: false, error: 'Upload a PDF, a Word document (.docx), or photos (JPEG, PNG or WEBP) of the blank form.' }
  if (documents.length > 1 || (documents.length && photos.length)) return { ok: false, error: 'Upload one PDF or Word document, or photos of the pages, not both.' }
  if (photos.length > 6) return { ok: false, error: 'Upload at most 6 photos, one for each page.' }
  const files: Prepared[] = []
  let total = 0
  for (const file of chosen) {
    const blob = PHOTOS.includes(file.type) ? await smaller(file) : file
    total += blob.size
    if (total > MAX_BYTES) return { ok: false, error: documents.length ? 'The file is too large. Try a smaller PDF, or photos of the pages instead.' : 'The photos are too large together. Try fewer pages at a time.' }
    files.push({ name: file.name, type: blob.type || file.type, data: base64(await blob.arrayBuffer()) })
  }
  return { ok: true, files }
}
