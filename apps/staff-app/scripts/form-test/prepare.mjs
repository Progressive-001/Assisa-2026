// Step 1, prepare: turn each test form into exactly what the browser would send for it: the page
// images (JPEG, at most 2000 tall) and, for each page, its layout (the lines, boxes, letter cells and
// tick squares found in its pixels, and where each printed word is). Free: no network call to any
// paid service, nothing is sent anywhere. A Word file is sent as it is.
//
//   node scripts/form-test/prepare.mjs [01 02 ...] [--no-ocr] [--all-pages]
//
// Out: prepared/<form>/manifest.json, page-1.jpg ..., page-1.layout.json ... (or the .docx).
// Pages past the browser's limit of 6 are left out unless you pass --all-pages (the browser would
// refuse such a PDF: the manifest says so).

import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { chooseForms, ensure, loadApp, options, PREPARED, SOURCES } from './app.mjs'
import { keptPage, drawPage, openPdf, pixelsOf, wordsOf } from './pdf.mjs'
import { drawnShapes } from './shapes.mjs'

const { flags, rest } = options(process.argv.slice(2))
// The browser's own limits (src/features/forms/prepare.ts): the files together, the request, a page, the pages.
const BROWSER = { maxBytes: 3_100_000, maxRequest: 4_300_000, maxPageBytes: 700_000, maxPages: 6 }
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'

const app = await loadApp()
const { findSpots, leaderSpots, findBlocks } = await app.load('/src/features/forms/layout.ts')
const { uploadsFrom, MAX_FILES, MAX_UPLOAD } = await app.load('/server/formReader.ts')
const drawn = await app.load('/src/features/forms/drawn.ts')

let ocr
const getOcr = async () => {
  const { startOcr } = await import('./ocr.mjs')
  return (ocr ??= await startOcr(findBlocks))
}

const kb = (n) => `${Math.round(n / 1000)} KB`
const results = []

for (const form of chooseForms(rest)) {
  const started = Date.now()
  const out = ensure(join(PREPARED, form))
  const docx = readFileSyncOr(join(SOURCES, `${form}.docx`))
  const manifest = { form, kind: docx ? 'docx' : 'pdf', files: [], notes: [], overLimits: [] }

  try {
    if (docx) {
      const name = `${form}.docx`
      writeFileSync(join(out, name), docx)
      manifest.files.push({ name, type: DOCX, file: name, bytes: docx.length })
      manifest.pagesInFile = 0
      if (docx.length > BROWSER.maxBytes) manifest.overLimits.push(`files together ${kb(docx.length)} over ${kb(BROWSER.maxBytes)}`)
    } else {
      const { task, doc } = await openPdf(join(SOURCES, `${form}.pdf`))
      manifest.pagesInFile = doc.numPages
      if (doc.numPages > BROWSER.maxPages) manifest.overLimits.push(`${doc.numPages} pages, the browser takes at most ${BROWSER.maxPages}`)
      const count = flags['all-pages'] ? doc.numPages : Math.min(doc.numPages, BROWSER.maxPages)
      if (count < doc.numPages) manifest.notes.push(`only the first ${count} pages prepared (use --all-pages for the rest)`)
      const wordsFrom = new Set()
      for (let n = 1; n <= count; n++) {
        const page = await doc.getPage(n)
        const { canvas, viewport, base } = await drawPage(page)
        const text = await wordsOf(page, viewport)
        const pixels = pixelsOf(canvas)
        // The PDF's own words; with (almost) none, its words are drawn: read them off the picture.
        let words = text.words
        let rules = []
        let dropped = 0
        const timing = Date.now()
        if (text.words.length < 5) {
          if (flags['no-ocr']) {
            words = []
            wordsFrom.add('none (OCR skipped)')
          } else {
            words = await (await getOcr()).read(canvas)
            wordsFrom.add('ocr')
          }
        } else {
          wordsFrom.add('text layer')
          // The same two steps the browser takes (prepare.ts): the drawn rules, and the words tidied.
          rules = drawn.rulesFrom(await drawnShapes(page, page.getViewport({ scale: 1 }), drawn), { w: base.width, h: base.height })
          words = drawn.tidyWords(text.words, pixels)
          dropped = text.words.length - words.length
        }
        const drawnMs = Date.now() - timing
        const spots = leaderSpots(text.runs, findSpots(pixels), pixels)
        const kept = keptPage(canvas, BROWSER.maxPageBytes)
        if (!kept) {
          manifest.overLimits.push(`page ${n} too detailed to keep under ${kb(BROWSER.maxPageBytes)}`)
          continue
        }
        const image = `page-${n}.jpg`
        writeFileSync(join(out, image), kept.data)
        writeFileSync(join(out, `page-${n}.layout.json`), JSON.stringify({ spots, words, ...(rules.length ? { rules } : {}) }))
        manifest.files.push({ name: `${form} page ${n}.jpg`, type: 'image/jpeg', file: image, bytes: kept.data.length, w: kept.w, h: kept.h, layout: `page-${n}.layout.json`, spots: spots.length, words: words.length, rules: rules.length, wordsDropped: dropped, rulesMs: drawnMs })
        if (kept.data.length > BROWSER.maxPageBytes * 0.95) manifest.notes.push(`page ${n} is ${kb(kept.data.length)}, close to the ${kb(BROWSER.maxPageBytes)} page limit`)
      }
      manifest.words = [...wordsFrom].join(', ')
      await task.destroy()
    }
    const total = manifest.files.reduce((n, f) => n + f.bytes, 0)
    manifest.totalBytes = total
    manifest.requestBytes = Math.round(total * (4 / 3))
    if (total > BROWSER.maxBytes) manifest.overLimits.push(`files together ${kb(total)} over ${kb(BROWSER.maxBytes)}`)
    if (manifest.requestBytes > BROWSER.maxRequest) manifest.overLimits.push(`request ${kb(manifest.requestBytes)} over ${kb(BROWSER.maxRequest)}`)

    // What the server makes of it: the same check it runs on a real upload.
    const body = {
      files: manifest.files.map((f) => ({
        name: f.name,
        type: f.type,
        data: readFileSync(join(out, f.file)).toString('base64'),
        ...(f.w ? { w: f.w, h: f.h, layout: JSON.parse(readFileSync(join(out, f.layout), 'utf8')) } : {}),
      })),
    }
    const checked = uploadsFrom(body)
    manifest.serverCheck = checked.ok ? 'accepted' : `refused: ${checked.error}`
    if (!checked.ok) manifest.overLimits.push(`server ${manifest.serverCheck}`)
    const sent = JSON.stringify(body).length
    manifest.sentBytes = sent
    if (sent > MAX_UPLOAD) manifest.overLimits.push(`sent ${kb(sent)} over the server's ${kb(MAX_UPLOAD)}`)
    if (total > MAX_FILES) manifest.overLimits.push(`files ${kb(total)} over the server's ${kb(MAX_FILES)}`)
  } catch (e) {
    manifest.error = String(e?.message ?? e).slice(0, 200)
    manifest.overLimits.push('could not be prepared')
  }
  manifest.seconds = Math.round((Date.now() - started) / 1000)
  manifest.ok = !manifest.error && manifest.overLimits.length === 0
  writeFileSync(join(out, 'manifest.json'), JSON.stringify(manifest, null, 1))
  results.push(manifest)
  console.log(`${form.slice(0, 2)}  ${String(manifest.files.length).padStart(2)} of ${String(manifest.pagesInFile).padStart(2)} pages  ${kb(manifest.totalBytes ?? 0).padStart(7)}  words: ${manifest.words ?? '-'}  ${manifest.ok ? 'ok' : 'OVER: ' + (manifest.error ?? manifest.overLimits.join('; '))}  (${manifest.seconds}s)`)
}

await ocr?.end()
await app.close()
console.log(`\n${results.filter((r) => r.ok).length} of ${results.length} forms fit the upload limits. Saved under ${PREPARED}`)

function readFileSyncOr(path) {
  try {
    return readFileSync(path)
  } catch {
    return undefined
  }
}
