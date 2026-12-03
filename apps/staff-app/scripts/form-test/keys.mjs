// Step 3, keys: draft the answer key of each test form, the list of every box and tick box a perfect
// reader would find, and a picture of each page with those boxes drawn on it so a person can check
// them by eye. Free: it only reads the PDF files.
//
//   node scripts/form-test/keys.mjs [11 13 ...]       (run prepare first: the pictures use its pages)
//
// Where each box comes from:
//   fillable fields   the PDF itself says where each field is: exact boxes.
//   drawn lines and boxes   a typed PDF: the rectangles, lines and typed dots in the file, and the printed
//                     words for each label: a rough draft, to correct by eye.
//   nothing           a scan (no printed words to read), or a Word file (it has no page): an empty key,
//                     "to draw by hand".
// Every key is written with "checked": false. Turn it to true only after going through its overlay.
//
// Out: keys/<form>.json, overlays/<form>/page-N.png.
//
// A key's boxes are in FRACTIONS OF THE PAGE (0 to 1): x and y of the box's top left corner from the page's
// top left corner, w and h its width and height. Fractions, like the reader's own boxes, so a page may be
// drawn at any size. kind is one of text, date, number, cells, tick, signature, photo, office.

import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createCanvas, loadImage } from '@napi-rs/canvas'
import { chooseForms, ensure, KEYS, loadApp, options, OVERLAYS, PREPARED, SOURCES } from './app.mjs'
import { openPdf } from './pdf.mjs'
import { fieldsOf, pageShapes } from './shapes.mjs'

const { rest } = options(process.argv.slice(2))
const app = await loadApp()
const { draftPage, kindFrom, labelFor } = await app.load('/scripts/form-test/draft.ts')
const { tidy } = await app.load('/scripts/form-test/geometry.ts')
const { inReadingOrder } = await app.load('/scripts/form-test/score.ts')
const drawn = await app.load('/src/features/forms/drawn.ts')

const UNITS = 'Fractions of the page (0 to 1): x and y of the box’s top left corner from the page’s top left, w and h its width and height.'
const COLOURS = { text: '#d11a2a', date: '#b5179e', number: '#1565c0', cells: '#e07a00', tick: '#0a8a3a', signature: '#6a1b9a', photo: '#00838f', office: '#666666' }
const clean = (s) => s.replace(/\s+/g, ' ').replace(/[:\s]+$/, '').trim().slice(0, 80)

/** The key of a PDF with fillable fields: each field is exactly one box. */
function fromFields(fields, page, pageNumber, words) {
  const boxes = []
  for (const f of fields) {
    if (f.push) continue
    const label = clean(f.tip || labelFor(f.box, words) || f.name)
    const place = tidy({ x: f.box.x / page.w, y: f.box.y / page.h, w: f.box.w / page.w, h: f.box.h / page.h })
    let kind
    if (f.type === 'Btn') {
      kind = 'tick'
      boxes.push({ page: pageNumber, box: place, kind, label: f.radio ? clean(`${f.tip || f.name}: ${f.option}`) : label, group: f.radio ? clean(f.name) : undefined, source: 'fillable field' })
      continue
    }
    kind = f.type === 'Sig' ? 'signature' : f.comb ? 'cells' : kindFrom(label, 'text')
    boxes.push({ page: pageNumber, box: place, kind, label, source: 'fillable field' })
  }
  return boxes
}

async function overlay(form, key) {
  const dir = ensure(join(OVERLAYS, form))
  let drawn = 0
  const pages = [...new Set(key.boxes.map((b) => b.page))]
  for (const n of pages) {
    const file = join(PREPARED, form, `page-${n}.jpg`)
    if (!existsSync(file)) continue
    const image = await loadImage(readFileSync(file))
    const canvas = createCanvas(image.width, image.height)
    const g = canvas.getContext('2d')
    g.drawImage(image, 0, 0)
    g.font = `${Math.max(11, Math.round(image.width / 110))}px sans-serif`
    g.textBaseline = 'bottom'
    for (const b of key.boxes.filter((k) => k.page === n)) {
      const x = b.box.x * image.width
      const y = b.box.y * image.height
      const w = b.box.w * image.width
      const h = b.box.h * image.height
      g.lineWidth = 2
      g.strokeStyle = COLOURS[b.kind] ?? '#d11a2a'
      g.fillStyle = `${COLOURS[b.kind] ?? '#d11a2a'}22`
      g.fillRect(x, y, w, h)
      g.strokeRect(x, y, w, h)
      const tag = b.id.replace(/^p\d+-/, '')
      const width = g.measureText(tag).width + 4
      g.fillStyle = COLOURS[b.kind] ?? '#d11a2a'
      g.fillRect(x, y - 15, width, 15)
      g.fillStyle = '#fff'
      g.fillText(tag, x + 2, y)
    }
    writeFileSync(join(dir, `page-${n}.png`), canvas.toBuffer('image/png'))
    drawn++
  }
  return drawn
}

const summary = []
for (const form of chooseForms(rest)) {
  const docx = !existsSync(join(SOURCES, `${form}.pdf`))
  const key = { form, units: UNITS, checked: false, note: '', source: 'nothing', pages: [], boxes: [] }
  const prepared = existsSync(join(PREPARED, form, 'manifest.json')) ? JSON.parse(readFileSync(join(PREPARED, form, 'manifest.json'), 'utf8')) : undefined
  if (docx) {
    key.note = 'Word document: it has no pages and no boxes to draw. The reader reads it as text. To draw by hand if a key is wanted.'
  } else {
    const { task, doc } = await openPdf(join(SOURCES, `${form}.pdf`))
    const count = Math.min(doc.numPages, prepared?.files.length ?? 6)
    let fieldCount = 0
    let wordCount = 0
    const perPage = []
    for (let n = 1; n <= count; n++) {
      const page = await doc.getPage(n)
      const shapes = await pageShapes(page, drawn)
      key.pages.push({ w: Math.round(shapes.size.w * 100) / 100, h: Math.round(shapes.size.h * 100) / 100 })
      const fields = await fieldsOf(page)
      fieldCount += fields.filter((f) => !f.push).length
      wordCount += shapes.words.length
      perPage.push({ n, size: shapes.size, shapes, fields })
    }
    if (fieldCount >= 5) {
      key.source = 'fillable fields'
      key.note = 'Exact boxes from the PDF’s own fillable fields. Kinds and labels are guesses. Check by eye.'
      for (const p of perPage) key.boxes.push(...inReadingOrder(fromFields(p.fields, p.size, p.n, p.shapes.words)))
    } else if (wordCount >= 20) {
      key.source = 'drawn lines and boxes'
      key.note = 'Rough draft from the lines, rectangles and typed dots in the file. Expect missed boxes, extra boxes and wrong kinds. Check by eye and fix.'
      let id = 1
      for (const p of perPage) {
        const drafted = draftPage(p.size, p.shapes, p.n, id)
        id += drafted.length
        key.boxes.push(...drafted)
      }
    } else {
      key.note = 'A scan or drawn page: no printed words in the file to read, so nothing is drafted. To draw by hand.'
    }
    if (doc.numPages > count) key.note += ` Only the first ${count} of ${doc.numPages} pages are covered (the upload takes at most 6).`
    await task.destroy()
  }
  // The ids of the fillable fields' boxes, in order, page by page.
  const used = {}
  for (const b of key.boxes) if (!b.id) b.id = `p${b.page}-${(used[b.page] = (used[b.page] ?? 0) + 1)}`
  writeFileSync(join(ensure(KEYS), `${form}.json`), JSON.stringify(key, null, 1))
  const pictures = key.boxes.length ? await overlay(form, key) : 0
  const sure = key.source === 'fillable fields' ? 'exact boxes' : key.source === 'drawn lines and boxes' ? 'rough draft' : 'empty, to draw by hand'
  summary.push({ form: form.slice(0, 2), count: key.boxes.length, sure, pictures })
  console.log(`${form.slice(0, 2)}  ${String(key.boxes.length).padStart(3)} boxes  ${sure.padEnd(22)} ${pictures} overlay${pictures === 1 ? '' : 's'}`)
}
console.log(`\nKeys in ${KEYS}\nOverlays in ${OVERLAYS}\nEvery key says "checked": false until a person has gone through its overlay.`)
await app.close()
