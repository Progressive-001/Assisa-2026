// The transaction complaint form, as a paper form on two A4 pages (a made-up bank's): drawn here, box
// by box, so the form-first screen can fill it in with Assisa's cursor like the account opening form.
// It is the complaint form's own details (WORKFLOW), in its own order and its own three sections
// (A. Customer details, B. Complaint details, C. What the customer would like). The drawing and the
// places are made from one list, so a box cannot be drawn in one place and filled in another.
//
// A made-up bank, plainly: "Sandbox Bank Plc", marked SYNTHETIC on both pages. Pure: nothing here
// touches the page or the network.

import type { Box, FieldDef, Place, Workflow } from '../types.ts'
import { PCM } from '../features/language/lines/pcm.ts'
import type { Scenario } from '../features/guest/scenarios.ts'
import { detailOf } from '../features/guest/scenarios.ts'
import { WORKFLOW } from './workflow.ts'

// ── The page: A4 in 595 × 842 units, drawn at twice that ──

const PAGE_W = 595
const PAGE_H = 842
const SCALE = 2
const W = PAGE_W * SCALE
const H = PAGE_H * SCALE
const M = 40
const GAP = 14
const HALF = (PAGE_W - 2 * M - GAP) / 2
const INK = '#14213d'
const FAINT = '#9aa5b8'

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const frac = (x: number, y: number, w: number, h: number): Box => ({
  x: +(x / PAGE_W).toFixed(4),
  y: +(y / PAGE_H).toFixed(4),
  w: +(w / PAGE_W).toFixed(4),
  h: +(h / PAGE_H).toFixed(4),
})

// ── What goes where ──

type Spec =
  | { how: 'text'; key: string }
  | { how: 'area'; key: string; h: number }
  | { how: 'cells'; key: string; count: number; prefix?: string }
  | { how: 'ticks'; key: string; perRow: number }

type Row =
  | { bar: string }
  | { pair: [Spec, Spec?] }
  | { full: Spec }

const PAGES: Row[][] = [
  [
    { bar: 'A. Customer details' },
    { pair: [{ how: 'text', key: 'customerName' }, { how: 'cells', key: 'accountNumber', count: 10 }] },
    { pair: [{ how: 'cells', key: 'phone', count: 11 }, { how: 'text', key: 'email' }] },
    { full: { how: 'area', key: 'address', h: 46 } },
    { bar: 'B. Complaint details' },
    { full: { how: 'ticks', key: 'complaintType', perRow: 3 } },
    { pair: [{ how: 'cells', key: 'txnDate', count: 8 }, { how: 'cells', key: 'amount', count: 9, prefix: '₦' }] },
    { full: { how: 'ticks', key: 'txnType', perRow: 3 } },
    { full: { how: 'ticks', key: 'channel', perRow: 4 } },
  ],
  [
    { bar: 'B. Complaint details (continued)' },
    { full: { how: 'text', key: 'txnRef' } },
    { full: { how: 'area', key: 'description', h: 150 } },
    { bar: 'C. What the customer would like' },
    { full: { how: 'ticks', key: 'resolution', perRow: 1 } },
  ],
]

const SECTIONS: { title: string; keys: string[] }[] = [
  { title: 'Customer details', keys: ['customerName', 'accountNumber', 'phone', 'email', 'address'] },
  { title: 'Complaint details', keys: ['complaintType', 'txnDate', 'amount', 'txnType', 'channel', 'txnRef', 'description'] },
  { title: 'What the customer would like', keys: ['resolution'] },
]

const def = (key: string): FieldDef => {
  const found = WORKFLOW.fields.find((f) => f.key === key)
  if (!found) throw new Error(`The complaint form has no detail "${key}"`)
  return found
}

/** A row of letter cells, as boxes. */
function cellsOf(x: number, y: number, w: number, h: number, count: number, prefix: boolean): Box[] {
  const start = prefix ? x + 16 : x
  const each = (w - (prefix ? 16 : 0)) / count
  return Array.from({ length: count }, (_, i) => frac(start + i * each, y, each, h))
}

function draw(pageIndex: number, rows: Row[], places: Record<string, Place>): string {
  const out: string[] = []
  const text = (x: number, y: number, s: string, size: number, weight = 400, fill = INK, anchor = 'start') =>
    out.push(`<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}">${esc(s)}</text>`)
  const rect = (x: number, y: number, w: number, h: number, stroke = INK, width = 0.8) =>
    out.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="${stroke}" stroke-width="${width}"/>`)

  // The bank's heading.
  out.push(`<rect x="${M}" y="30" width="30" height="30" rx="5" fill="${INK}"/>`)
  text(M + 15, 52, 'S', 17, 700, '#fff', 'middle')
  text(M + 40, 44, 'SANDBOX BANK PLC', 15, 700)
  text(M + 40, 58, 'Transaction Complaint Form', 10.5)
  text(PAGE_W - M, 44, `Page ${pageIndex + 1} of ${PAGES.length}`, 8.5, 400, INK, 'end')
  text(PAGE_W - M, 58, 'SYNTHETIC: NOT A REAL BANK FORM', 7.5, 700, '#b0412e', 'end')
  let y = 74
  if (pageIndex === 0) {
    text(M, 82, 'Please write clearly in CAPITAL LETTERS and tick (✓) the boxes that apply.', 9)
    y = 90
  }
  out.push(`<line x1="${M}" y1="${y}" x2="${PAGE_W - M}" y2="${y}" stroke="${INK}" stroke-width="1.5"/>`)
  y += 16

  const label = (x: number, at: number, f: FieldDef) =>
    text(x, at, f.label.toUpperCase() + (f.required ? '' : '  (optional)'), 7.5, 700)

  const single = (spec: Spec, x: number, w: number): number => {
    const f = def(spec.key)
    label(x, y + 6, f)
    const top = y + 11
    if (spec.how === 'ticks') return 0
    const h = spec.how === 'area' ? spec.h : 24
    if (spec.how === 'cells') {
      const prefix = !!spec.prefix
      if (prefix) text(x + 2, top + 16, spec.prefix as string, 11, 400)
      const count = spec.count
      const start = prefix ? x + 16 : x
      const each = (w - (prefix ? 16 : 0)) / count
      for (let i = 0; i < count; i++) rect(start + i * each, top, each, h)
      places[spec.key] = { page: pageIndex + 1, box: frac(x, top, w, h), cells: cellsOf(x, top, w, h, count, prefix) }
    } else {
      rect(x, top, w, h)
      places[spec.key] = { page: pageIndex + 1, box: frac(x, top, w, h) }
    }
    return h + 11
  }

  for (const row of rows) {
    if ('bar' in row) {
      out.push(`<rect x="${M}" y="${y}" width="${PAGE_W - 2 * M}" height="20" fill="${INK}"/>`)
      text(M + 8, y + 14, row.bar.toUpperCase(), 9.5, 700, '#fff')
      y += 32
      continue
    }
    if ('pair' in row) {
      const [left, right] = row.pair
      const a = single(left, M, right ? HALF : PAGE_W - 2 * M)
      const b = right ? single(right, M + HALF + GAP, HALF) : 0
      y += Math.max(a, b) + 14
      continue
    }
    const spec = row.full
    if (spec.how !== 'ticks') {
      y += single(spec, M, PAGE_W - 2 * M) + 14
      continue
    }
    // A row of tick boxes: one square beside each printed option.
    const f = def(spec.key)
    label(M, y + 6, f)
    const options = f.options ?? []
    const column = (PAGE_W - 2 * M) / spec.perRow
    const ticks: Record<string, Box> = {}
    options.forEach((option, i) => {
      const x = M + (i % spec.perRow) * column
      const top = y + 14 + Math.floor(i / spec.perRow) * 24
      rect(x, top, 11, 11)
      text(x + 17, top + 9, option, 9)
      ticks[option] = frac(x, top, 11, 11)
    })
    const rowsUsed = Math.ceil(options.length / spec.perRow)
    places[spec.key] = {
      page: pageIndex + 1,
      box: frac(M, y + 14, PAGE_W - 2 * M, rowsUsed * 24 - 8),
      ticks,
    }
    y += 14 + rowsUsed * 24 + 8
  }

  if (pageIndex === PAGES.length - 1) {
    text(M, y + 4, 'The customer signs the printed form at the counter. Assisa never asks for a PIN, password or OTP.', 8.5, 400, FAINT)
  }
  text(PAGE_W / 2, PAGE_H - 28, 'Sandbox Bank Plc · synthetic form for the Assisa demo · RC 000000', 7.5, 400, INK, 'middle')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${PAGE_W} ${PAGE_H}" font-family="Arial, Helvetica, sans-serif"><rect width="${PAGE_W}" height="${PAGE_H}" fill="#fff"/>${out.join('')}</svg>`
}

const places: Record<string, Place> = {}

/** The two pages, as SVG pictures, with their size. Drawing them sets where every box is. */
export const COMPLAINT_PAGES = PAGES.map((rows, i) => ({ svg: draw(i, rows, places), w: W, h: H }))

/** The complaint form's questions in Nigerian Pidgin, as the kiosk asks them in a Pidgin conversation. */
const pidginOf = (key: string): FieldDef['pcm'] => {
  const said = (PCM.complaintQuestions as Record<string, { question: string; simpler?: string; askFor?: string }>)[key]
  return said ? { question: said.question, simpler: said.simpler, askFor: said.askFor } : undefined
}

/** The complaint form with its boxes: the same details as WORKFLOW, in the same order, each with where
 *  it is written. Its id is the complaint's own, so a request made from it is a complaint request. */
export const COMPLAINT_FORM: Workflow = {
  ...WORKFLOW,
  institution: 'Sandbox Bank Plc',
  summary: WORKFLOW.summary,
  sections: SECTIONS,
  // The form says CAPITAL LETTERS: a name is written that way.
  capitalLetters: true,
  pages: COMPLAINT_PAGES.map(({ w, h }) => ({ w, h })),
  fields: WORKFLOW.fields.map((f) => ({ ...f, place: places[f.key], pcm: pidginOf(f.key) ?? f.pcm })),
}

// ── The chosen situation, as the tap-to-answer on each question ──

/** What each made-up situation ticks, in the form's own words. */
const TICKS: Record<string, { complaintType: string; txnType: string; channel: string; resolution: string }> = {
  transfer: { complaintType: 'Transfer not received', txnType: 'Transfer', channel: 'Mobile app', resolution: 'Refund or reverse it' },
  twice: { complaintType: 'Debited twice', txnType: 'Card payment', channel: 'POS terminal', resolution: 'Refund or reverse it' },
  atm: { complaintType: 'ATM debited, no cash', txnType: 'ATM withdrawal', channel: 'ATM', resolution: 'Refund or reverse it' },
  unknown: { complaintType: 'Unrecognised debit', txnType: 'Transfer', channel: 'Mobile app', resolution: 'Block my card and investigate' },
}

/** "Use my own words": believable made-up answers of each box's own kind (a name, an account number, a
 *  day a day or two back, an amount, a choice from the box's own options), never a placeholder. */
const OWN_WORDS: Record<string, { en: string; pcm?: string }> = {
  customerName: { en: 'Adaeze Okafor' },
  accountNumber: { en: '0123456789' },
  phone: { en: '0803 412 8891' },
  email: { en: 'adaeze.okafor@example.com' },
  address: { en: '18 Bode Thomas Street, Surulere, Lagos' },
  complaintType: { en: 'Unrecognised debit' },
  txnDate: { en: 'Yesterday' },
  amount: { en: '₦50,000' },
  txnType: { en: 'Transfer' },
  channel: { en: 'Mobile app' },
  txnRef: { en: 'SBX-0042' },
  description: { en: 'Money left my account yesterday, but I did not make the payment.', pcm: 'Money comot for my account yesterday, but I no make the payment.' },
  resolution: { en: 'Refund or reverse it' },
}

/**
 * The chosen situation's made-up details as what the form screen offers on each question, by the
 * detail's key. "Use my own words" (no situation) offers the form's usual made-up answers instead.
 */
export function complaintSuggestions(s: Scenario | null): Record<string, { en: string; pcm?: string }> {
  if (!s) return OWN_WORDS
  const ticks = TICKS[s.id]
  const same = (value: string) => ({ en: value })
  return {
    customerName: same(detailOf(s, 'Name')),
    accountNumber: same(detailOf(s, 'Account')),
    phone: same(detailOf(s, 'Phone')),
    email: same(detailOf(s, 'Email')),
    address: same(detailOf(s, 'Address')),
    txnDate: same(s.when),
    amount: same(s.amount),
    txnRef: same(`SBX-${s.id.toUpperCase()}-0042`),
    description: { en: s.tryLine, pcm: s.pidginLine },
    ...(ticks
      ? {
          complaintType: same(ticks.complaintType),
          txnType: same(ticks.txnType),
          channel: same(ticks.channel),
          resolution: same(ticks.resolution),
        }
      : {}),
  }
}
