// From what was read on an uploaded blank form to a form Assisa can fill in. Pure rules, used by the
// server after the reading service has read the form, and kept apart so every rule is tested.
//
// The reading service only describes the form: its boxes, their labels, the questions to ask. The
// rules here decide everything that matters for safety and privacy, whatever the service says:
// - Assisa never asks for a secret (a PIN, password, OTP, card number, BVN, NIN, ID number, a
//   security answer): those boxes are left for the customer to fill in by hand at the counter.
// - Signatures, photos and stamps are for the paper form; boxes for the bank's own use are left out.
// - Phone and account numbers are said aloud only by their last 4 digits; the email and address are
//   never said aloud. That is set here by the kind of detail, never taken from the reading.
// - A question that mentions a secret, holds long numbers, a link, or "AI" is replaced by a plain one.

import type { Box, FieldDef, FieldKind, FieldWording, Place, Workflow } from '../../types.ts'
import { words, type Layout } from './layout.ts'
import { anchorAll } from './labelPlace.ts'

// ── What the reading service returns ──

export const RAW_KINDS = ['text', 'longtext', 'name', 'money', 'date', 'phone', 'email', 'account', 'address', 'reference', 'choice', 'multi_choice', 'yes_no', 'number', 'signature', 'photo', 'stamp'] as const
export const WHO_FILLS = ['customer', 'bank_staff', 'bank_only'] as const
export const SENSITIVE = ['none', 'pin_password_otp', 'card', 'national_id', 'security_answer', 'signature'] as const

export type RawField = {
  label: string
  printed_text: string
  kind: (typeof RAW_KINDS)[number]
  who_fills: (typeof WHO_FILLS)[number]
  sensitive: (typeof SENSITIVE)[number]
  required: boolean
  options: string[]
  question: string
  simpler: string
  ask_for: string | null
  /** Only needed after a certain answer to an earlier box (its label, and that answer). */
  only_if?: { box: string; answer: string } | null
  /** The page the box is on, counted from 1 (0: not known, as in a Word document). */
  page: number
  /** Where the answer is written on that page: the empty box or line, as fractions of the page. */
  box: Box | null
  /** For tick boxes: where each printed option's tick square is. */
  option_boxes: (Box & { option: string })[]
  /** Filled by Assisa, never asked (the date a form is signed on): the customer is not asked for it. */
  inferred?: boolean
  /** A row of letter cells (set here from the page, never by the reading): one letter in each. */
  cells?: Box[]
  write_ins?: (Box & { option: string })[]
  copies?: { page: number; box: Box }[]
}

export type RawForm = {
  form_name: string
  institution: string | null
  summary: string
  /** The form could be read (a clear, blank form). */
  readable: boolean
  /** Why it couldn't be read well (blurred, filled in, not a form…). */
  problems: string[]
  identity_needed: boolean
  identity_reason: string | null
  sections: { title: string; fields: RawField[] }[]
}

/** A box that was left out of the questions, and why: shown to staff before they publish. */
export type LeftOut = { label: string; why: string }

export type Reading =
  | { ok: true; form: Workflow; left: LeftOut[]; notes: string[] }
  | { ok: false; problems: string[] }

// ── Limits ──

export const MAX_FIELDS = 40
export const MAX_ASKED = 30
const MAX_OPTIONS = 12

// ── Words ──

/** A secret Assisa never asks for, said or written. */
export const SECRET =
  /\b(pin|pins|password|passcode|pass code|otp|one[- ]time (pass(word|code)?|code)|cvv|cvc|cvv2|card (number|no\.?)|security (question|answer)|secret (question|answer|word)|mother'?s maiden|maiden name|bvn|bank verification|nin|national identi(ty|fication)( number| no\.?)?|(passport|driver'?s licen[cs]e|voter'?s card|id(entity)? card|identification|means of id(entification)?) (number|no\.?)|token)\b/i
const SIGNATURE = /\b(signature|sign here|thumb ?print|specimen)\b/i
const PHOTO = /\b(passport photo(graph)?|photograph|photo)\b/i
const BANK_USE = /\b(official use|for bank use|bank use only|for office use|office use only|staff use|for official|approved by|authori[sz]ed by|verified by|checked by)\b/i
/** A box about someone other than the customer (their next of kin, a referee…). */
const OTHER_PERSON = /\b(kin|referee|guarantor|beneficiar\w*|spouse|husband|wife|introducer|witness|mandate|signator\w*|parent|guardian|mother|father|employer|company|business)\b/i
const NAME_PART = /^(surname|last name|family name|first name|given names?|forenames?|other names?|middle names?)$/i
const FULL_NAME = /^(full name|name|names|name in full|full names|customer'?s? (full )?name|account (holder'?s? )?name|applicant'?s? (full )?name)$/i
/** Keys the complaint form uses: an uploaded form's detail never shares one by accident. */
const COMPLAINT_KEYS = new Set(['complaintType', 'amount', 'txnDate', 'txnType', 'channel', 'txnRef', 'resolution', 'description'])

const plain = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** Text from the reading: no control characters, single spaces, at most `max` characters. */
export function clean(v: unknown, max: number): string {
  return String(typeof v === 'string' ? v : '').replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, max).trim()
}

/** A label as a key: letters only, camelCase ("Next of kin’s phone number" → nextOfKinsPhoneNumber). */
export function keyOf(label: string): string {
  const words = label
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/['’]s\b/gi, 's')
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter(Boolean)
  let key = ''
  for (const w of words) {
    const next = key ? key + w[0].toUpperCase() + w.slice(1) : w
    if (next.length > 30) break
    key = next
  }
  return key.length >= 2 ? key : 'detail'
}

/** Tick-box options as people say them: "☐ Savings" → "Savings", "Other (please specify)" → "Other". */
function cleanOptions(options: unknown): string[] {
  const out: string[] = []
  for (const o of Array.isArray(options) ? options : []) {
    const t = clean(o, 60)
      .replace(/^[\s☐☑☒□■▢◻⬜○●•*·\-–[\]()]+/u, '')
      .replace(/\s*\((please )?(tick|specify|state)[^)]*\)\s*$/i, '')
      .replace(/\s*[:.]+$/, '')
      .trim()
    if (t && /\p{L}|\d/u.test(t) && !out.some((x) => x.toLowerCase() === t.toLowerCase())) out.push(t)
    if (out.length === MAX_OPTIONS) break
  }
  return out
}

/** A line Assisa may say: a short question, about nothing secret, with no long numbers or links. */
export function sayable(line: string, question = true): boolean {
  if (!line) return false
  // A question, maybe with a short word after it ("… date of birth? It's on your ID.").
  if (question && !line.includes('?')) return false
  if (line.split(/\s+/).length > 25) return false
  if (SECRET.test(line) || /\d{4,}|https?:|www\.|@/i.test(line) || /\bA\.?I\b/.test(line)) return false
  return true
}

const lower = (label: string) => (/^[A-Z][a-z]/.test(label) ? label[0].toLowerCase() + label.slice(1) : label)

/** "Savings or Current", "Single, Married or Widowed". */
const orList = (options: string[]) => (options.length > 1 ? `${options.slice(0, -1).join(', ')} or ${options.at(-1)}` : (options[0] ?? ''))

/** The question to ask when the reading's own isn't fit to say. */
function plainQuestion(label: string, kind: FieldKind, required: boolean, options?: string[]): string {
  if (kind === 'choice' && options?.length) return `For your ${lower(label)}, is it ${orList(options)}?`
  if (!required) return `Do you have ${/^[aeiou]/i.test(label) ? 'an' : 'a'} ${lower(label)}? It’s fine if you don’t.`
  return `What is your ${lower(label)}?`
}

/** The kind of detail, as Assisa reads it, from the reading's kind (and the options it found). */
function kindOf(raw: RawField['kind'], options: string[]): { kind: FieldKind; options?: string[]; hint?: string; note?: string } {
  switch (raw) {
    case 'yes_no':
      return { kind: 'choice', options: ['Yes', 'No'] }
    case 'choice':
      return options.length >= 2 ? { kind: 'choice', options } : { kind: 'text' }
    case 'multi_choice':
      return { kind: 'text', hint: options.length ? `You can say more than one: ${orList(options)}.` : undefined, note: 'more than one may be ticked, so the customer’s answer is written in' }
    case 'name':
    case 'number':
      return { kind: 'text' }
    case 'text':
    case 'longtext':
    case 'money':
    case 'date':
    case 'phone':
    case 'email':
    case 'account':
    case 'address':
    case 'reference':
      return { kind: raw }
    default:
      return { kind: 'text' }
  }
}

/** One field from the reading, checked: anything not of the expected shape becomes safe defaults. */
/** A box on the page, checked: inside the page, and big enough to write in. */
export function boxOf(v: unknown): Box | undefined {
  if (!plain(v)) return undefined
  const n = (k: string) => (typeof v[k] === 'number' && Number.isFinite(v[k]) ? (v[k] as number) : NaN)
  const [x, y, w, h] = [n('x'), n('y'), n('w'), n('h')]
  if ([x, y, w, h].some(Number.isNaN) || x < 0 || y < 0 || x >= 1 || y >= 1 || w < 0.004 || h < 0.004) return undefined
  const r = (k: number) => Math.round(k * 10000) / 10000
  return { x: r(x), y: r(y), w: r(Math.min(w, 1 - x)), h: r(Math.min(h, 1 - y)) }
}

/** Which part of a name a box is for. */
const partOf = (label: string): 'surname' | 'first' | 'other' | undefined =>
  /surname|last name|family name/i.test(label) ? 'surname' : /first name|given name|forename/i.test(label) ? 'first' : /other name|middle name/i.test(label) ? 'other' : undefined

/** The same option, as printed or as tidied ("Others (Specify)" is the option "Others"). */
/** Questions answered by ticking a square. */
const TICK_KINDS = new Set(['choice', 'multi_choice', 'yes_no'])

/** The same option, as printed or as tidied ("Others (Specify)" is the option "Others"). */
const sameOption = (a: string, b: string) => {
  const key = (s: string) => (cleanOptions([s])[0] ?? s).toLowerCase().replace(/[^a-z0-9]/g, '')
  return key(a) === key(b)
}

/** Where the detail is written on the real form, if the reading found it. */
function placeOf(f: RawField, pages: number, options?: string[]): Place | undefined {
  if (!f.box || f.page < 1 || f.page > pages) return undefined
  const place: Place = { page: f.page, box: f.box }
  if (f.cells?.length) place.cells = f.cells
  if (f.copies?.length) place.also = f.copies
  if (options && f.option_boxes.length) {
    const ticks: Record<string, Box> = {}
    for (const o of options) {
      const found = f.option_boxes.find((b) => sameOption(b.option, o) || (o === 'Yes' && /^y/i.test(b.option)) || (o === 'No' && /^n/i.test(b.option)))
      if (found) ticks[o] = { x: found.x, y: found.y, w: found.w, h: found.h }
    }
    if (Object.keys(ticks).length) place.ticks = ticks
  }
  if (options && f.write_ins?.length) {
    const writeIn: Record<string, Box> = {}
    for (const o of options) {
      const found = f.write_ins.find((b) => sameOption(b.option, o))
      if (found) writeIn[o] = { x: found.x, y: found.y, w: found.w, h: found.h }
    }
    if (Object.keys(writeIn).length) place.writeIn = writeIn
  }
  return place
}

/** Every box once. The reading sometimes lists one box twice, once for each answer to an earlier
 *  question ("Main account number" only if Savings, and again only if Current): those are one box,
 *  asked whatever the answer, so they would otherwise take each other's places on the page. */
function oneEach(fields: RawField[]): RawField[] {
  const out: RawField[] = []
  const near = (a: Box | null, b: Box | null) => !!a && !!b && Math.abs(a.x - b.x) < 0.02 && Math.abs(a.y - b.y) < 0.02
  // Split by answer: both "only if" the same earlier box, for different answers.
  const byAnswer = (a: RawField, b: RawField) => !!a.only_if && !!b.only_if && words(a.only_if.box) === words(b.only_if.box) && words(a.only_if.answer) !== words(b.only_if.answer)
  for (const f of fields) {
    const twin = out.find(
      (o) =>
        o.kind === f.kind &&
        o.page === f.page &&
        words(o.label) === words(f.label) &&
        words(o.printed_text) === words(f.printed_text) &&
        (byAnswer(o, f) || (near(o.box, f.box) && (!o.only_if || !f.only_if || words(o.only_if.box) === words(f.only_if.box)))),
    )
    if (!twin) {
      out.push(f)
      continue
    }
    // The same box for another answer: it applies whatever the answer is.
    if (twin.only_if && f.only_if && words(twin.only_if.answer) !== words(f.only_if.answer)) twin.only_if = null
  }
  return out
}

function rawField(v: unknown): RawField | undefined {
  if (!plain(v)) return undefined
  const label = clean(v.label, 80)
  if (!label) return undefined
  const pick = <T extends readonly string[]>(x: unknown, list: T, fallback: T[number]): T[number] => (typeof x === 'string' && (list as readonly string[]).includes(x) ? x : fallback)
  return {
    label,
    printed_text: clean(v.printed_text, 200),
    kind: pick(v.kind, RAW_KINDS, 'text'),
    who_fills: pick(v.who_fills, WHO_FILLS, 'customer'),
    sensitive: pick(v.sensitive, SENSITIVE, 'none'),
    required: v.required === true,
    options: Array.isArray(v.options) ? v.options.map(String) : [],
    question: clean(v.question, 200),
    simpler: clean(v.simpler, 200),
    ask_for: typeof v.ask_for === 'string' ? clean(v.ask_for, 200) : null,
    only_if: plain(v.only_if) && typeof v.only_if.box === 'string' && typeof v.only_if.answer === 'string' ? { box: clean(v.only_if.box, 80), answer: clean(v.only_if.answer, 60) } : null,
    ...(v.inferred === true ? { inferred: true } : {}),
    page: typeof v.page === 'number' && Number.isInteger(v.page) ? v.page : 0,
    box: boxOf(v.box) ?? null,
    option_boxes: (Array.isArray(v.option_boxes) ? v.option_boxes : []).flatMap((o) => {
      const b = boxOf(o)
      return b && plain(o) && typeof o.option === 'string' ? [{ ...b, option: clean(o.option, 60) }] : []
    }),
  }
}

/** The option an answer means, loosely: case and punctuation folded, a plural as the singular, and an option
 *  whose words start the answer ("Others" for "Others (Specify)"). The longest such option wins. */
function matchOption(options: string[], answer: string): string | undefined {
  const fold = (s: string) => words(s).split(' ').map((w) => w.replace(/(?<=\w\w)s$/, '')).join(' ')
  const said = fold(answer)
  const exact = options.find((o) => fold(o) === said)
  if (exact) return exact
  return options
    .filter((o) => fold(o) && (said.startsWith(`${fold(o)} `) || fold(o).startsWith(`${said} `)))
    .sort((a, b) => b.length - a.length)[0]
}

// ── Tables: a grid of rows, asked one row at a time ──
//
// A form can print a row several times ("Item 1", "Qty 1", "Price 1", then "Item 2", "Qty 2"...). Asking
// every row would use up the question limit before the rest of the form. So the first row is asked as
// usual, and each row after it only when the row before it was filled in: its first question is
// "Any other item? If so, what is it?", and a "no" passes over the rest of the table.

/** Rows asked at most; the rest are left for the staff member. */
const MAX_ROWS = 5
/** A table has at least this many rows. Two ("Address line 1", "Address line 2") is not a table. */
const MIN_ROWS = 3
/** Details that repeat by number but are not rows of a table. */
const NOT_A_ROW = /\b(line|address|phone|telephone|mobile|e ?mail|email)\b/
/** The raw kinds of a box that can be asked as "Any other item?". */
const WRITTEN_KINDS = new Set<RawField['kind']>(['text', 'longtext', 'name'])
/** Words before a row number that do not name the row (a "Name 2" row is asked as "Any other entry?"). */
const NOT_A_HEAD = new Set(['name', 'names', 'number', 'no', 'amount', 'date', 'detail', 'details', 'line', 'qty', 'price', 'total', 'the', 'for', 'and', 'with'])

/** A label's row: "Item 3" is row 3 of the pattern "item #". Only a 1 or 2 digit number that is not first
 *  (a leading number is the form's question number); a year or an ID is never a row. */
function rowOf(label: string): { pattern: string; n: number; head: string } | undefined {
  const parts = words(label).split(' ')
  const numbers = parts.filter((p) => /^\d+$/.test(p))
  if (numbers.length !== 1) return undefined
  const at = parts.indexOf(numbers[0])
  const n = Number(numbers[0])
  if (at === 0 || numbers[0].length > 2 || n < 1) return undefined
  const kin = parts.slice(Math.max(0, at - 3), at).join(' ') === 'next of kin'
  return { pattern: parts.map((p, i) => (i === at ? '#' : p)).join(' '), n, head: kin ? 'next of kin' : parts[at - 1] }
}

/** Rows that are people: the next one is asked as "who", not "what". */
const PEOPLE = new Set(['child', 'children', 'person', 'beneficiary', 'member', 'guest', 'dependant', 'dependent', 'nominee', 'next of kin'])

/** The word that names a row ("item", "child"), for the question that asks for the next one. */
function rowHead(label: string): { head: string; person: boolean } {
  const head = rowOf(label)?.head ?? ''
  const ok = (/^[a-z]{3,}$/.test(head) || head === 'next of kin') && !NOT_A_HEAD.has(head) && sayable(`Any other ${head}?`)
  return ok ? { head, person: PEOPLE.has(head) } : { head: 'entry', person: false }
}

/**
 * The tables in one section, found from the labels alone. A table is a run of boxes, each named by a row
 * number, where every name that repeats goes 1, 2, 3 ... with no gaps and none twice, at least three rows
 * (so "Address line 1, 2" is not one). The section comes back with each table's boxes put row by row and
 * the rows past the fifth left for staff, and the rows kept, to be asked one at a time later.
 */
function findTables(section: RawField[], left: LeftOut[]): { fields: RawField[]; tables: RawField[][][] } {
  const rowInfo = new Map(section.map((f) => [f, rowOf(f.label)]))
  const rowIn = (f: RawField) => rowInfo.get(f)!
  const candidate = (f: RawField) =>
    f.who_fills === 'customer' &&
    f.sensitive === 'none' &&
    !['signature', 'photo', 'stamp', 'address', 'phone', 'email', 'account'].includes(f.kind) &&
    !NOT_A_ROW.test(words(f.label)) &&
    !SECRET.test(f.label) &&
    !!rowIn(f)
  const out: RawField[] = []
  const tables: RawField[][][] = []
  for (let i = 0; i < section.length; ) {
    if (!candidate(section[i])) {
      out.push(section[i++])
      continue
    }
    let end = i
    while (end < section.length && candidate(section[end])) end++
    const run = section.slice(i, end)
    i = end
    const names = new Map<string, number[]>()
    for (const f of run) {
      const { pattern, n } = rowIn(f)!
      names.set(pattern, [...(names.get(pattern) ?? []), n])
    }
    const whole = [...names.values()].every((ns) => ns.length >= MIN_ROWS && [...ns].sort((a, b) => a - b).every((n, k) => n === k + 1))
    if (!whole) {
      out.push(...run)
      continue
    }
    const count = Math.max(...run.map((f) => rowIn(f)!.n))
    const rows = Array.from({ length: count }, (_, k) => run.filter((f) => rowIn(f)!.n === k + 1))
    for (const f of rows.slice(MAX_ROWS).flat()) left.push({ label: f.label, why: `A table asks at most ${MAX_ROWS} rows: this one was left for the staff member.` })
    const kept = rows.slice(0, MAX_ROWS)
    tables.push(kept)
    out.push(...kept.flat())
  }
  return { fields: out, tables }
}

/**
 * The form Assisa can fill in, from what was read: the questions to ask, the boxes left out (and
 * why), and notes for staff. Not a form (nothing to ask the customer): the problems instead.
 */
/**
 * `pages`: the real form's pages kept as images (their size in pixels), so each answer can be
 * written in its own box on them. None: Assisa's own layout is used (a Word document).
 */
export function normalise(raw: unknown, id: string, pageList: { w: number; h: number; layout?: Layout }[] = []): Reading {
  if (!plain(raw)) return { ok: false, problems: ['The form could not be read.'] }
  const problems = (Array.isArray(raw.problems) ? raw.problems : []).map((p) => clean(p, 200)).filter(Boolean).slice(0, 5)
  const sectionsIn = (Array.isArray(raw.sections) ? raw.sections : []).filter(plain).slice(0, 20)
  const pages = pageList.map(({ w, h }) => ({ w, h }))
  // Every box, read; then each put in its place on the page from what is printed there (layout.ts).
  const read = sectionsIn.map((s) => oneEach((Array.isArray(s.fields) ? s.fields : []).map(rawField).filter((f): f is RawField => !!f)))
  if (pageList.some((p) => p.layout)) anchorAll(read.flat(), pageList.map((p) => ({ layout: p.layout, ratio: p.h / p.w })))
  // Tables: their boxes put row by row, and the rows past the fifth left for staff, before any limit is counted.
  const left: LeftOut[] = []
  const tables: RawField[][][] = []
  for (const [si, section] of read.entries()) {
    const found = findTables(section, left)
    read[si] = found.fields
    tables.push(...found.tables)
  }

  const fields: FieldDef[] = []
  const sections: { title: string; keys: string[] }[] = []
  const handwritten: string[] = []
  const notes: string[] = []
  const used = new Set<string>()
  // Which key each box became, by its label (for "only if" links between boxes).
  const keyByLabel = new Map<string, string>()
  const onlyIf: [FieldDef, { box: string; answer: string }][] = []
  // The detail each box of the reading became, to find a table's boxes again.
  const defOf = new Map<RawField, FieldDef>()
  // The printed options of each detail that is answered by ticking, to match an "only if" answer to one.
  const optionsOf = new Map<FieldDef, string[]>()
  let nameParts = 0
  // The printed label of the box the customer's name goes in ("Account Name"), to know it again.
  let namePrinted = ''
  const byHand = (label: string, why: string) => {
    if (!handwritten.includes(label)) handwritten.push(label)
    left.push({ label, why })
  }
  const keyFor = (wanted: string) => {
    let key = COMPLAINT_KEYS.has(wanted) ? `form${wanted[0].toUpperCase()}${wanted.slice(1)}` : wanted
    const base = key
    for (let n = 2; used.has(key); n++) key = `${base}${['', '', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'][n] ?? 'More'.repeat(n)}`
    used.add(key)
    return key
  }

  for (const [si, s] of sectionsIn.entries()) {
    const title = clean(s.title, 60) || 'Details'
    const aboutOther = OTHER_PERSON.test(title)
    const keys: string[] = []
    for (const f of read[si]) {
      // A filled-in value (a long number) where a label should be: never kept.
      if (/\d{6,}/.test(f.label)) {
        notes.push('A box looked filled in, so it was left out. Please upload a blank form.')
        continue
      }
      // Secrets: never asked; the customer fills them in by hand.
      if ((f.sensitive !== 'none' && f.sensitive !== 'signature') || SECRET.test(f.label)) {
        byHand(f.label, 'Assisa never asks for this. The customer fills it in by hand at the counter.')
        continue
      }
      if (f.kind === 'signature' || f.sensitive === 'signature' || SIGNATURE.test(f.label)) {
        byHand(f.label, 'Signed by hand on the printed form.')
        continue
      }
      if (f.kind === 'photo' || PHOTO.test(f.label)) {
        byHand(f.label, 'Attached by hand to the printed form.')
        continue
      }
      if (f.who_fills === 'bank_only' || f.kind === 'stamp' || BANK_USE.test(f.label) || BANK_USE.test(title)) {
        left.push({ label: f.label, why: 'For the bank’s own use: filled in by the bank, not asked.' })
        continue
      }
      if (fields.length >= MAX_FIELDS) {
        left.push({ label: f.label, why: `The form has more than ${MAX_FIELDS} boxes: this one was left out.` })
        continue
      }

      const staff = f.who_fills === 'bank_staff'
      // An address in boxes over several rows can come back as a long text: it is still an address
      // (kept private like one, and shortened like one to fit its boxes).
      const kindRead = (f.kind === 'longtext' || f.kind === 'text') && /\baddress\b/i.test(f.label) && !/e-?mail/i.test(f.label) ? 'address' : f.kind
      const mapped = kindOf(kindRead, cleanOptions(f.options))
      const otherPerson = aboutOther || OTHER_PERSON.test(f.label)
      // The customer's own name, in parts on the form (surname, first name, other names): asked as one.
      const isNamePart = !staff && !otherPerson && (NAME_PART.test(f.label) || FULL_NAME.test(f.label) || (f.kind === 'name' && !used.has('customerName')))
      if (isNamePart) {
        nameParts++
        // Another part of the name: its box is kept, so each part is written where it belongs.
        const name = fields.find((d) => d.key === 'customerName')
        const part = partOf(f.label)
        if (name && part && f.box && name.place && f.page === name.place.page) name.place.parts = [...(name.place.parts ?? []), { part, box: f.box }]
        // The whole name asked for again ("I, ………… (ACCOUNT NAME)" at the end of the terms): the
        // same answer is written there too.
        else if (name?.place && !part && f.box && f.page >= 1 && f.page <= pages.length && !(f.page === name.place.page && f.box === name.place.box)) {
          name.place.also = [...(name.place.also ?? []), { page: f.page, box: f.box }, ...(f.copies ?? [])]
        }
        if (used.has('customerName')) continue
      }
      // The name's own label printed again ("(ACCOUNT NAME)" at the end of the terms): the name is
      // written there too, not asked again.
      const name = namePrinted && f.printed_text && words(f.printed_text) === namePrinted ? fields.find((d) => d.key === 'customerName') : undefined
      if (name && !TICK_KINDS.has(f.kind)) {
        if (name.place && f.box && f.page >= 1 && f.page <= pages.length) name.place.also = [...(name.place.also ?? []), { page: f.page, box: f.box }, ...(f.copies ?? [])]
        continue
      }
      // The usual details keep the usual keys, so Assisa's own reading of them applies.
      const canonical =
        isNamePart ? 'customerName'
        : staff || otherPerson ? undefined
        : mapped.kind === 'phone' && !used.has('phone') ? 'phone'
        : mapped.kind === 'email' && !used.has('email') ? 'email'
        : mapped.kind === 'account' && !used.has('accountNumber') ? 'accountNumber'
        : mapped.kind === 'address' && !used.has('address') ? 'address'
        : undefined
      // A box in another person's section says whose it is: "Surname (Next of kin)".
      // A group more than one of may be ticked is named by its own printed label (the reading
      // prints one example option in the label): "Services", not "Debit Card (Mastercard)".
      const named = aboutOther && !OTHER_PERSON.test(f.label) ? `${f.label} (${title})` : f.kind === 'multi_choice' && f.printed_text ? f.printed_text : f.label
      const key = canonical ? (used.add(canonical), canonical) : keyFor(keyOf(named))
      if (key === 'customerName' && f.printed_text && !namePrinted) namePrinted = words(f.printed_text)
      const kind: FieldKind = key === 'customerName' ? 'text' : mapped.kind
      const label = key === 'customerName' ? 'Full name' : named
      if (mapped.note) notes.push(`${label}: ${mapped.note}.`)

      const def: FieldDef = { key, label, kind, route: staff ? 'staff-only' : 'ai', required: f.required || key === 'customerName', critical: false }
      // Written by Assisa, never asked: a date she fills in herself.
      if (f.inferred) def.inferred = true
      if (mapped.options) def.options = mapped.options
      if (mapped.hint) def.hint = mapped.hint
      // Read-back policy, by the kind of detail (never from the reading).
      if (kind === 'phone' || kind === 'account') Object.assign(def, { spoken: 'masked', shown: 'masked' })
      if (kind === 'email' || kind === 'address') Object.assign(def, { spoken: 'omit', shown: 'masked' })
      def.critical = kind === 'money' || kind === 'account' || (kind === 'date' && def.required)
      if (!staff) {
        if (key === 'customerName') {
          def.question = 'May I have your full name, please?'
          def.simpler = 'What is your name?'
        } else {
          const asked = f.options.length ? f.options : def.options
          def.question = sayable(f.question) ? f.question : plainQuestion(named, kind, def.required, asked)
          def.simpler = sayable(f.simpler) ? f.simpler : def.question
          if (!def.required && f.ask_for && sayable(f.ask_for, false)) def.askFor = f.ask_for
        }
      }
      // Several may be ticked: each option keeps its square, and every one the customer names is ticked.
      // A group more than one of may be ticked (the reading says so; the customer's words keep their
      // own form): its options are known even though the answer is written in, not chosen from a list.
      const ticked = def.options ?? (TICK_KINDS.has(f.kind) ? cleanOptions(f.options) : undefined)
      const place = pages.length ? placeOf(f, pages.length, ticked?.length ? ticked : undefined) : undefined
      if (place) {
        def.place = place
        const part = key === 'customerName' ? partOf(f.label) : undefined
        if (part) place.parts = [{ part, box: place.box }]
      }
      fields.push(def)
      defOf.set(f, def)
      if (ticked?.length) optionsOf.set(def, ticked)
      keys.push(key)
      keyByLabel.set(words(f.label), key)
      if (f.printed_text) keyByLabel.set(words(f.printed_text), keyByLabel.get(words(f.printed_text)) ?? key)
      if (f.only_if) onlyIf.push([def, f.only_if])
    }
    if (keys.length) sections.push({ title, keys })
  }
  if (pages.length) {
    const lost = fields.filter((d) => !d.place).length
    if (lost) notes.push(`Assisa couldn’t find where ${lost === 1 ? 'one detail goes' : `${lost} details go`} on the page. Drag ${lost === 1 ? 'it' : 'them'} into place before publishing.`)
  }
  if (nameParts > 1) notes.push('The name boxes (surname, first name, other names) are asked as one full name.')

  // A box needed only after a certain answer to an earlier one: skipped when the answer is another.
  for (const [def, link] of onlyIf) {
    const key = keyByLabel.get(words(link.box))
    const on = key && key !== def.key ? fields.find((d) => d.key === key) : undefined
    if (!on || fields.indexOf(on) > fields.indexOf(def)) continue
    // The answer is the option as the reading words it: "Others (Specify)" is the option "Others". A detail with
    // no printed options is matched on the words said; one with options and no match is always asked, since an
    // answer that can never be matched would never ask it.
    const options = optionsOf.get(on) ?? on.options ?? []
    const answer = options.length ? matchOption(options, link.answer) : link.answer
    if (answer) def.when = { key: on.key, is: answer }
  }

  // Two questions asked in the same words ("What is the date?" for each signatory): each says which.
  const sameAsk = new Map<string, FieldDef[]>()
  for (const d of fields) if (d.question && d.route !== 'staff-only') sameAsk.set(d.question.toLowerCase(), [...(sameAsk.get(d.question.toLowerCase()) ?? []), d])
  for (const same of sameAsk.values()) {
    if (same.length < 2) continue
    for (const d of same) {
      d.question = `What is the ${d.label[0].toLowerCase()}${d.label.slice(1)}?`
      if (d.simpler && same.some((o) => o !== d && o.simpler === d.simpler)) d.simpler = d.question
    }
  }

  // Tables: row 1 is asked as usual. Each row after it is asked only when the row before it was filled in,
  // by "Any other item?"; a "no" there passes over the rest of that row and of the table.
  const rowFirst = new Set<FieldDef>()
  for (const table of tables) {
    const rows = table.map((row) => row.flatMap((raw) => (defOf.has(raw) ? [{ raw, def: defOf.get(raw)! }] : [])))
    for (let k = 1; k < rows.length; k++) {
      const row = rows[k]
      const before = rows[k - 1][0]?.def
      const first = row[0]
      // A row that holds a required box, or a box already tied to an answer, is always asked; so is a row
      // whose first box is not something written ("Any other item?" would not fit it).
      if (!before || !first || row.some((c) => c.def.required || c.def.when) || !WRITTEN_KINDS.has(first.raw.kind)) continue
      const { head, person } = rowHead(first.raw.label)
      first.def.question = `Any other ${head}? If so, ${person ? 'who' : 'what is it'}?`
      first.def.simpler = `Is there another ${head}? You can say no.`
      first.def.pcm = { question: `You get any other ${head}? If you get, ${person ? 'who be am' : 'wetin be am'}?`, simpler: `Another ${head} dey? You fit talk say no.` }
      first.def.another = { head, person }
      delete first.def.askFor
      row.forEach((c, i) => {
        c.def.when = { key: i === 0 ? before.key : first.def.key, filled: true }
      })
      rowFirst.add(first.def)
    }
  }

  // Every form asks the customer's name first: Assisa addresses them by it.
  if (!used.has('customerName')) {
    fields.unshift({ key: 'customerName', label: 'Full name', kind: 'text', route: 'ai', required: true, critical: false, question: 'May I have your full name, please?', simpler: 'What is your name?' })
    if (sections[0]) sections[0].keys.unshift('customerName')
    else sections.push({ title: 'Details', keys: ['customerName'] })
  }
  // At most MAX_ASKED questions for the customer: a longer form is better filled in with staff.
  // A box that waits for an answer goes with the one it waited for (a table's later boxes), and a box asked
  // only for one answer loses that condition: it cannot wait for a question that is no longer asked.
  const cut = (f: FieldDef) => {
    if (!fields.includes(f)) return
    fields.splice(fields.indexOf(f), 1)
    for (const s of sections) s.keys = s.keys.filter((k) => k !== f.key)
    left.push({ label: f.label, why: `Assisa asks at most ${MAX_ASKED} questions: this one was left for the staff member.` })
    for (const d of [...fields]) {
      if (d.when?.key !== f.key) continue
      if (d.when.filled) cut(d)
      else delete d.when
    }
  }
  // A table's later rows count as one question each ("Any other item?"), not as every box in the row.
  let asked = 0
  for (const f of [...fields]) {
    if (f.route === 'staff-only' || !fields.includes(f)) continue
    if (f.when?.filled && !rowFirst.has(f)) continue
    if (++asked <= MAX_ASKED) continue
    cut(f)
  }

  const askable = fields.filter((f) => f.route !== 'staff-only' && f.key !== 'customerName')
  if (!askable.length) {
    const why = raw.readable === false && problems.length ? problems : ['No questions for the customer were found on this form. Please upload a clear photo or PDF of the blank form.']
    return { ok: false, problems: why }
  }
  if (raw.readable === false) notes.push(...problems.map((p) => `When reading: ${p}`))

  const hasAccount = fields.some((f) => f.kind === 'account')
  const form: Workflow = {
    id,
    name: clean(raw.form_name, 80) || 'Uploaded form',
    institution: clean(raw.institution, 80) || undefined,
    summary: clean(raw.summary, 200) || 'Uploaded form.',
    version: 1,
    identityRequired: raw.identity_needed === true || hasAccount,
    identityReason: clean(raw.identity_reason, 200) || 'The bank confirms who you are before this form is filled in.',
    fields,
    sections: sections.filter((s) => s.keys.length),
    handwritten,
    ...(pages.length ? { pages } : {}),
  }
  return { ok: true, form, left, notes: [...new Set(notes)] }
}

// ── The questions in Pidgin ──
// Written after the form is read (server/formPidgin.ts), for conversations in Nigerian Pidgin. Every
// Pidgin line goes through the same checks as an English question; one that fails is dropped, and
// Assisa asks that question in English instead.

/** Words a bank's Pidgin never uses: street words, and "una" ("you" to more than one person). */
const NOT_FOR_A_BANK = /\b(una|oya|omo|how far|my guy|bros|oga)\b/i

/** A Pidgin line Assisa may say: as for English (`sayable`), and no street words. */
export function sayablePidgin(line: string, question = true): boolean {
  return sayable(line, question) && !NOT_FOR_A_BANK.test(line)
}

/** The customer's name is asked the same way on every form. */
export const PIDGIN_NAME: FieldWording = { question: 'Please, wetin be your full name?', simpler: 'Wetin be your name?' }

/** A question still waiting for (some of) its Pidgin wording. */
export function needsPidgin(def: FieldDef): boolean {
  if (def.route === 'staff-only' || !def.question) return false
  return !def.pcm?.question || !def.pcm.simpler || (!!def.askFor && !def.pcm.askFor)
}

/** One question's Pidgin wording as written, checked line by line. */
export function pidginWording(def: FieldDef, raw: unknown): FieldWording {
  if (!plain(raw)) return {}
  const out: FieldWording = {}
  const question = clean(raw.question, 200)
  const simpler = clean(raw.simpler, 200)
  const askFor = clean(raw.ask_for, 200)
  if (sayablePidgin(question)) out.question = question
  if (sayablePidgin(simpler)) out.simpler = simpler
  if (def.askFor && sayablePidgin(askFor, false)) out.askFor = askFor
  return out
}

/**
 * The form with the Pidgin wordings written for it (`written`: what came back, by key). Only what is
 * still missing is filled in, so a staff member's own Pidgin is never replaced; and a question whose
 * English changed while it was being written (`sent`: the English as sent) is left as it is.
 */
export function withPidgin(form: Workflow, written: Record<string, unknown>, sent: Map<string, string | undefined>): { form: Workflow; added: number } {
  let added = 0
  const fields = form.fields.map((def) => {
    if (!needsPidgin(def) || !sent.has(def.key) || sent.get(def.key) !== def.question) return def
    const got = def.key === 'customerName' ? PIDGIN_NAME : pidginWording(def, written[def.key])
    const pcm: FieldWording = { ...def.pcm }
    for (const part of ['question', 'simpler', 'askFor'] as const) {
      if (!pcm[part] && got[part]) {
        pcm[part] = got[part]
        added++
      }
    }
    return Object.keys(pcm).length ? { ...def, pcm } : def
  })
  return { form: added ? { ...form, fields } : form, added }
}

// ── Changes staff make before publishing ──

export type FormEdit =
  | { key: string; question?: string; simpler?: string; required?: boolean; remove?: true; pcm?: FieldWording }
  | { name: string }
  | { identityRequired: boolean }
  | { key: string; place: Place }

const withoutWhen = ({ when: _when, ...rest }: FieldDef): FieldDef => rest

/** Apply one change from staff: the wording of a question, whether it is needed, removing it, the
 *  form's name, or the identity check. Never a detail's kind or privacy. Returns the problem if the
 *  change can't be made. */
export function applyEdit(form: Workflow, edit: unknown): { ok: true; form: Workflow } | { ok: false; error: string } {
  if (!plain(edit)) return { ok: false, error: 'The change must be an object' }
  if ('name' in edit) {
    const name = clean(edit.name, 80)
    return name ? { ok: true, form: { ...form, name } } : { ok: false, error: 'The form needs a name' }
  }
  if ('identityRequired' in edit) {
    if (typeof edit.identityRequired !== 'boolean') return { ok: false, error: 'identityRequired must be true or false' }
    if (!edit.identityRequired && form.fields.some((f) => f.kind === 'account')) return { ok: false, error: 'A form with an account number always has the bank’s identity check' }
    return { ok: true, form: { ...form, identityRequired: edit.identityRequired } }
  }
  const key = typeof edit.key === 'string' ? edit.key : ''
  const at = form.fields.findIndex((f) => f.key === key)
  if (at < 0) return { ok: false, error: 'No such question on this form' }
  const def = { ...form.fields[at] }
  if ('place' in edit) {
    const p = plain(edit.place) ? edit.place : {}
    const page = typeof p.page === 'number' && Number.isInteger(p.page) ? p.page : 0
    const box = boxOf(p.box)
    if (!form.pages?.length || page < 1 || page > form.pages.length || !box) return { ok: false, error: 'That isn’t a place on the form’s pages' }
    const known = new Set([...(def.options ?? []), ...Object.keys(def.place?.ticks ?? {})])
    const ticks = plain(p.ticks) ? Object.fromEntries(Object.entries(p.ticks).flatMap(([o, b]) => (known.has(o) && boxOf(b) ? [[o, boxOf(b)!]] : []))) : undefined
    const cells = Array.isArray(p.cells) ? p.cells.slice(0, 80).map(boxOf).filter((c): c is Box => !!c) : undefined
    const parts = Array.isArray(p.parts) ? p.parts.flatMap((q) => (plain(q) && ['surname', 'first', 'other'].includes(String(q.part)) && boxOf(q.box) ? [{ part: q.part as 'surname' | 'first' | 'other', box: boxOf(q.box)! }] : [])) : undefined
    const writeIn = plain(p.writeIn) ? Object.fromEntries(Object.entries(p.writeIn).flatMap(([o, b]) => (known.has(o) && boxOf(b) ? [[o, boxOf(b)!]] : []))) : undefined
    const also = Array.isArray(p.also)
      ? p.also.slice(0, 6).flatMap((a) => (plain(a) && typeof a.page === 'number' && Number.isInteger(a.page) && a.page >= 1 && a.page <= form.pages!.length && boxOf(a.box) ? [{ page: a.page, box: boxOf(a.box)! }] : []))
      : undefined
    def.place = {
      page,
      box,
      ...(cells?.length ? { cells } : {}),
      ...(ticks && Object.keys(ticks).length ? { ticks } : {}),
      ...(writeIn && Object.keys(writeIn).length ? { writeIn } : {}),
      ...(also?.length ? { also } : {}),
      ...(parts?.length ? { parts } : {}),
    }
    const fields = [...form.fields]
    fields[at] = def
    return { ok: true, form: { ...form, fields } }
  }
  if (edit.remove === true) {
    if (key === 'customerName') return { ok: false, error: 'Assisa always asks the customer’s name' }
    // A box that waited for the removed one waits for whatever the removed one waited for (or for nothing).
    const gone = form.fields[at]
    const rest = form.fields
      .filter((f) => f.key !== key)
      .map((f) => (f.when?.key === key ? (gone.when ? { ...f, when: gone.when } : withoutWhen(f)) : f))
    return { ok: true, form: { ...form, fields: rest, sections: form.sections?.map((s) => ({ ...s, keys: s.keys.filter((k) => k !== key) })) } }
  }
  for (const part of ['question', 'simpler'] as const) {
    if (!(part in edit)) continue
    const line = clean(edit[part], 200)
    if (!sayable(line)) return { ok: false, error: 'A question must ask something (with “?”), be at most 25 words, and never mention a PIN, password, BVN or other secret, long numbers or links' }
    def[part] = line
  }
  // The Pidgin wording: each line checked like the English; an empty one is taken away (English is used).
  if ('pcm' in edit) {
    if (!plain(edit.pcm)) return { ok: false, error: 'The Pidgin wording must be an object' }
    const pcm: FieldWording = { ...def.pcm }
    for (const part of ['question', 'simpler', 'askFor'] as const) {
      if (!(part in edit.pcm)) continue
      const line = clean(edit.pcm[part], 200)
      if (!line) {
        delete pcm[part]
        continue
      }
      if (part === 'askFor' && !def.askFor) return { ok: false, error: 'This question has nothing to say after “yes”' }
      if (!sayablePidgin(line, part !== 'askFor')) return { ok: false, error: 'A Pidgin question must ask something (with “?”), be at most 25 words, use no street words, and never mention a PIN, password, BVN or other secret, long numbers or links' }
      pcm[part] = line
    }
    if (Object.keys(pcm).length) def.pcm = pcm
    else delete def.pcm
  }
  if ('required' in edit) {
    if (typeof edit.required !== 'boolean') return { ok: false, error: 'required must be true or false' }
    if (key === 'customerName' && !edit.required) return { ok: false, error: 'Assisa always asks the customer’s name' }
    def.required = edit.required
    def.critical = def.kind === 'money' || def.kind === 'account' || (def.kind === 'date' && def.required)
  }
  const fields = [...form.fields]
  fields[at] = def
  return { ok: true, form: { ...form, fields } }
}
