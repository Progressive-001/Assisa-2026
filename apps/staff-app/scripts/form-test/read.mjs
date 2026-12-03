// Step 2, read: have the form reader read prepared forms, and save what it said. THIS IS THE ONLY STEP
// THAT SPENDS MONEY, and only with --spend. It calls the reader (OpenAI) exactly as the staff app does.
//
//   node --env-file=<your env file> scripts/form-test/read.mjs 11 13 --spend --max 2
//   node scripts/form-test/read.mjs 11 --mock --max 1            practice: a made-up reading, free
//
// The guards (budget.ts):
//   --spend       required for a real reading. Without it nothing is sent.
//   --max N       required: the most readings one run may make.
//   --budget $    the most all runs together may spend (default 1.50). The running total is kept in
//                 readings/ledger.json; a reading that could take it past the budget is not made.
// The key is read from the environment (OPENAI_API_KEY) and never printed or saved. This script never
// opens an env file itself: Node does, when you pass --env-file. It prints counts and cost only.
//
// Out: readings/<form>/<time>.json (the raw reading, the form Assisa makes from it, usage, cost) and
// readings/ledger.json.

import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { chooseForms, ensure, loadApp, options, PREPARED, READINGS } from './app.mjs'

const { flags, rest } = options(process.argv.slice(2), ['max', 'budget'])
const app = await loadApp()
const { mayStart, mayRead, charged, emptyLedger, DEFAULT_BUDGET } = await app.load('/scripts/form-test/budget.ts')
const { readForm, uploadsFrom, DEFAULT_FORM_MODEL } = await app.load('/server/formReader.ts')
const { costOf } = await app.load('/server/costs.ts')

const mock = Boolean(flags.mock)
const budget = flags.budget === undefined ? DEFAULT_BUDGET : Number(flags.budget)
const max = flags.max === undefined ? undefined : Number(flags.max)
const ledgerPath = join(ensure(READINGS), 'ledger.json')
let ledger = existsSync(ledgerPath) ? JSON.parse(readFileSync(ledgerPath, 'utf8')) : emptyLedger()

const chosen = rest.length ? chooseForms(rest) : []
const stop = async (message) => {
  console.error(message)
  await app.close()
  process.exit(1)
}

const go = mayStart({ spend: Boolean(flags.spend), mock, max, budget, spent: ledger.total, chosen: chosen.length })
if (!go.ok) await stop(go.reason)
// The key comes from the environment only. Its absence is said without showing anything.
const key = process.env.OPENAI_API_KEY
if (!mock && !key) await stop('No OPENAI_API_KEY in the environment. Pass your env file with: node --env-file=<file> ...')

const stamp = () => new Date().toISOString().replace(/[:.]/g, '-')
let made = 0
let runCost = 0

for (const form of chosen) {
  const dir = join(PREPARED, form)
  const manifestPath = join(dir, 'manifest.json')
  if (!existsSync(manifestPath)) {
    console.log(`${form.slice(0, 2)}  skipped: not prepared yet (run prepare first)`)
    continue
  }
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
  if (!manifest.ok) {
    console.log(`${form.slice(0, 2)}  skipped: over the upload limits (${manifest.error ?? manifest.overLimits.join('; ')})`)
    continue
  }
  // Before each real reading: does one more fit in the budget?
  if (!mock) {
    const more = mayRead(ledger.total, budget)
    if (!more.ok) {
      console.log(`${form.slice(0, 2)}  stopped: ${more.reason}`)
      break
    }
  }
  const body = {
    files: manifest.files.map((f) => ({
      name: f.name,
      type: f.type,
      data: readFileSync(join(dir, f.file)).toString('base64'),
      ...(f.w ? { w: f.w, h: f.h, layout: JSON.parse(readFileSync(join(dir, f.layout), 'utf8')) } : {}),
    })),
  }
  const checked = uploadsFrom(body)
  if (!checked.ok) {
    console.log(`${form.slice(0, 2)}  skipped: ${checked.error}`)
    continue
  }
  const started = Date.now()
  const result = await readForm({ key, model: DEFAULT_FORM_MODEL, mock, files: checked.files, id: form })
  made++
  const dollars = result.usage ? costOf(result.usage) : undefined
  const at = new Date().toISOString()
  const saved = {
    form,
    at,
    mock,
    model: DEFAULT_FORM_MODEL,
    seconds: Math.round((Date.now() - started) / 100) / 10,
    ok: result.ok,
    usage: result.usage ?? null,
    dollars: dollars ?? null,
    costKnown: dollars !== undefined,
    ...(result.ok ? { raw: result.raw, reading: result.reading } : { status: result.status, error: result.error, detail: result.detail }),
  }
  writeFileSync(join(ensure(join(READINGS, form)), `${stamp()}${mock ? '-mock' : ''}.json`), JSON.stringify(saved, null, 1))
  // A reading that failed can still have cost something: it is counted all the same.
  // A reading cut off before it says what it used is counted at the flat charge, never as free.
  if (!mock) {
    ledger = charged(ledger, form, dollars, at)
    writeFileSync(ledgerPath, JSON.stringify(ledger, null, 1))
    runCost += dollars ?? 0
  }
  const fields = result.ok && result.reading.ok ? result.reading.form.fields.length : 0
  console.log(`${form.slice(0, 2)}  ${result.ok ? `read, ${fields} boxes asked` : `failed (${result.status})`}  ${mock ? 'practice, $0' : `$${(dollars ?? 0).toFixed(4)}${dollars === undefined ? ' (unknown price, counted as the flat charge)' : ''}`}  ${saved.seconds}s`)
}

console.log(`\n${made} reading${made === 1 ? '' : 's'} made${mock ? ' (practice, nothing spent)' : `, $${runCost.toFixed(4)} this run, $${ledger.total.toFixed(4)} of $${budget.toFixed(2)} budget used in total`}`)
await app.close()
