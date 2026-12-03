// Step 4, score: compare saved readings with their answer keys. Free: it only reads files already
// saved, and never calls the reader.
//
//   node scripts/form-test/score.mjs [11 13 ...] [--mock] [--source raw|placed] [--file <reading.json>]
//
// For each form it takes its newest saved reading (a practice reading only with --mock) and the key in
// keys/<form>.json. --source raw (default) scores the boxes the reader drew; --source placed scores the
// boxes as Assisa puts them on the page's own lines and squares, the way a customer would see them.
// A key that says "checked": false is a draft: the numbers are only as good as the key.

import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { chooseForms, KEYS, loadApp, options, READINGS } from './app.mjs'

const { flags, rest } = options(process.argv.slice(2), ['source', 'file'])
const source = flags.source ?? 'raw'
if (!['raw', 'placed'].includes(source)) {
  console.error('--source must be raw or placed')
  process.exit(1)
}
const app = await loadApp()
const { readingBoxes, placedBoxes, scoreBoxes, total, row } = await app.load('/scripts/form-test/score.ts')

/** The newest saved reading of a form: a real one, or with --mock a practice one. */
function newest(form) {
  const dir = join(READINGS, form)
  if (!existsSync(dir)) return undefined
  const files = readdirSync(dir)
    .filter((f) => f.endsWith('.json') && f.includes('-mock') === Boolean(flags.mock))
    .sort()
  return files.length ? join(dir, files[files.length - 1]) : undefined
}

const forms = chooseForms(rest)
const scores = []
console.log(`Scoring ${source} boxes${flags.mock ? ' (practice readings)' : ''}. found / placed are of the key's boxes; kind / order are of the found ones.\n`)
for (const form of forms) {
  const name = form.slice(0, 34)
  const keyPath = join(KEYS, `${form}.json`)
  const key = existsSync(keyPath) ? JSON.parse(readFileSync(keyPath, 'utf8')) : { boxes: [], checked: false }
  const path = flags.file && forms.length === 1 ? String(flags.file) : newest(form)
  if (!path || !existsSync(path)) {
    console.log(`${name.padEnd(34)} no ${flags.mock ? 'practice ' : ''}reading saved yet`)
    continue
  }
  const saved = JSON.parse(readFileSync(path, 'utf8'))
  if (!saved.ok) {
    console.log(`${name.padEnd(34)} the reading failed (${saved.error ?? 'no detail'})`)
    continue
  }
  const reads = source === 'raw' ? readingBoxes(saved.raw) : placedBoxes(saved.reading)
  const score = scoreBoxes(key.boxes ?? [], reads)
  scores.push(score)
  console.log(row(name, score) + (key.boxes?.length && !key.checked ? '  (draft key)' : ''))
}

if (scores.some((s) => s.keyCount)) {
  console.log('-'.repeat(120))
  console.log(row('TOTAL (forms with a key)', total(scores)))
}
await app.close()
