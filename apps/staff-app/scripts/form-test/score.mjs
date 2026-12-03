// Step 4, score: compare saved readings with their answer keys. Free: it only reads files already
// saved, and never calls the reader.
//
//   node scripts/form-test/score.mjs [11 13 ...] [--mock] [--source raw|placed|replaced] [--file <reading.json>]
//
// For each form it takes its newest SUCCESSFUL saved reading (a practice reading only with --mock; a
// failed one is passed over) and the key in keys/<form>.json. With --file <reading.json> it scores that
// one file instead (it may be a failed reading, which is then said to have failed); name exactly one form.
//   --source raw (default)  the boxes the reader drew
//   --source placed         the boxes as Assisa put them on the page when the reading was made
//   --source replaced       the boxes as Assisa's code puts them today: the saved `raw` reading is run
//                           through the app's current normalise and placement code, in memory, with the
//                           freshly prepared layouts (prepared/<form>/). Use it to score a placement
//                           change without a new paid reading.
// A key that says "checked": false is a draft: the numbers are only as good as the key.

import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { chooseForms, KEYS, loadApp, options, PREPARED, READINGS } from './app.mjs'

const { flags, rest } = options(process.argv.slice(2), ['source', 'file'])
const source = flags.source ?? 'raw'
if (!['raw', 'placed', 'replaced'].includes(source)) {
  console.error('--source must be raw, placed or replaced')
  process.exit(1)
}
const app = await loadApp()
const { readingBoxes, placedBoxes, scoreBoxes, total, totalCaps, capsOf, row } = await app.load('/scripts/form-test/score.ts')
const { replace } = await app.load('/scripts/form-test/replace.ts')

/** The newest saved reading of a form that worked: a real one, or with --mock a practice one. A reading
 *  that failed (or a file that cannot be read) is passed over for the one before it. */
function newest(form) {
  const dir = join(READINGS, form)
  if (!existsSync(dir)) return undefined
  const files = readdirSync(dir)
    .filter((f) => f.endsWith('.json') && f !== 'ledger.json' && f.includes('-mock') === Boolean(flags.mock))
    .sort()
    .reverse()
  for (const f of files) {
    try {
      if (JSON.parse(readFileSync(join(dir, f), 'utf8')).ok === true) return join(dir, f)
    } catch {
      // not a reading: pass over it
    }
  }
  return undefined
}

/** The prepared pages of a form (size, bytes, layout), as prepare.mjs saved them. */
function preparedPages(form) {
  const dir = join(PREPARED, form)
  const manifestPath = join(dir, 'manifest.json')
  if (!existsSync(manifestPath)) return undefined
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
  if (!manifest.ok) return undefined
  return manifest.files.map((f) => ({ w: f.w, h: f.h, bytes: f.bytes, layout: f.layout && existsSync(join(dir, f.layout)) ? JSON.parse(readFileSync(join(dir, f.layout), 'utf8')) : undefined }))
}

const forms = chooseForms(rest)
if (flags.file !== undefined) {
  if (typeof flags.file !== 'string' || !rest.length || forms.length !== 1) {
    console.error('--file needs the path of one reading and exactly one form, for example: --file readings/11-oau-diploma/x.json 11')
    process.exit(1)
  }
  if (!existsSync(flags.file)) {
    console.error(`--file: no such file: ${flags.file}`)
    process.exit(1)
  }
}
const scores = []
const caps = []
console.log(`Scoring ${source} boxes${flags.mock ? ' (practice readings)' : ''}.`)
console.log('found / placed / wrong box are of the key boxes Assisa fills (not never-fill boxes, not table cells); placed needs overlap 0.5 and a matching label;')
console.log('wrong box = overlap 0.5 but another label; kind / order are of the found ones; table cells and never-fill boxes are scored apart.\n')
for (const form of forms) {
  const name = form.slice(0, 34)
  const keyPath = join(KEYS, `${form}.json`)
  const key = existsSync(keyPath) ? JSON.parse(readFileSync(keyPath, 'utf8')) : { boxes: [], checked: false }
  const path = flags.file !== undefined ? flags.file : newest(form)
  if (!path || !existsSync(path)) {
    console.log(`${name.padEnd(34)} no ${flags.mock ? 'practice ' : ''}successful reading saved yet`)
    continue
  }
  const saved = JSON.parse(readFileSync(path, 'utf8'))
  if (!saved.ok) {
    console.log(`${name.padEnd(34)} the reading failed (${saved.error ?? 'no detail'})`)
    continue
  }
  let reads
  let made = saved.reading
  if (source === 'raw') reads = readingBoxes(saved.raw)
  else if (source === 'placed') reads = placedBoxes(saved.reading)
  else {
    const pages = preparedPages(form)
    if (!pages) {
      console.log(`${name.padEnd(34)} not prepared yet (run prepare first)`)
      continue
    }
    made = replace(saved.raw, form, pages)
    reads = placedBoxes({ form: made.ok ? made.form : undefined })
  }
  const score = scoreBoxes(key.boxes ?? [], reads)
  const cap = capsOf(made, saved.raw)
  scores.push(score)
  caps.push(cap)
  console.log(row(name, score, cap) + (key.boxes?.length && !key.checked ? '  (draft key)' : ''))
}

if (scores.some((s) => s.keyCount)) {
  console.log('-'.repeat(200))
  console.log(row('TOTAL (forms with a key)', total(scores), totalCaps(caps)))
}
await app.close()
