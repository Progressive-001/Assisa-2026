// Scoring a saved reading against its answer key: how many of the boxes on the form did the reader
// find, did it put them in the right place with the right label, call them the right kind of box, list
// them in the right order, and how many boxes did it invent. Boxes Assisa never fills (a signature, a
// photo, the bank's own space, a BVN or NIN) and table cells are scored apart. Pure functions on saved
// data: free, and never calls the reader.

import { centre, holds, iou, type Box } from './geometry.ts'

/** The kinds of box an answer key names. "cells" is a row of letter cells; "office" is for the bank's use. */
export const KEY_KINDS = ['text', 'date', 'number', 'cells', 'tick', 'signature', 'photo', 'office'] as const
export type KeyKind = (typeof KEY_KINDS)[number]

/** One box on the real form. Its rectangle is in fractions of the page from its top left corner. */
export type KeyBox = { id: string; page: number; box: Box; kind: KeyKind; label: string; group?: string; section?: string; source?: string; /** A cell in a repeated row grid. Set by hand, or found from the labels (tableCells). */ table?: boolean }

/** The answer key for one form. `checked` stays false until a person has looked at every box. */
export type Key = { form: string; units: string; checked: boolean; note?: string; pages?: { w: number; h: number }[]; boxes: KeyBox[] }

/** A box the reader found, in the order it listed them. */
export type ReadBox = { page: number; box: Box; kind: KeyKind; label: string; /** The reading itself leaves this box to the customer or the bank (a signature, a photo, a secret, the bank's space): it does not ask for it. */ byRule?: boolean }

// ── The reading's boxes ──

type RawBox = { x?: number; y?: number; w?: number; h?: number }
type RawField = { label?: string; kind?: string; who_fills?: string; sensitive?: string; page?: number; box?: RawBox | null; option_boxes?: (RawBox & { option?: string })[] }

const asBox = (b: RawBox | null | undefined): Box | undefined => (b && [b.x, b.y, b.w, b.h].every((n) => typeof n === 'number' && Number.isFinite(n)) ? { x: b.x!, y: b.y!, w: b.w!, h: b.h! } : undefined)

/** The kind of box the reader's field is, in the key's words. */
export function kindOfField(f: { kind?: string; who_fills?: string }): KeyKind {
  if (f.who_fills === 'bank_only') return 'office'
  switch (f.kind) {
    case 'signature':
    case 'stamp':
      return 'signature'
    case 'photo':
      return 'photo'
    case 'date':
      return 'date'
    case 'money':
    case 'number':
    case 'phone':
    case 'account':
      return 'number'
    case 'choice':
    case 'multi_choice':
    case 'yes_no':
      return 'tick'
    default:
      return 'text'
  }
}

/** Every box in the reader's raw answer, in the order it listed them. A tick question gives one box
 *  for each option's square; any other box gives its one place. Boxes with no place are left out. */
export function readingBoxes(raw: unknown): ReadBox[] {
  const out: ReadBox[] = []
  const sections = ((raw as { sections?: { fields?: RawField[] }[] } | null)?.sections ?? []).filter(Boolean)
  for (const s of sections) {
    for (const f of s.fields ?? []) {
      const page = Number.isInteger(f.page) && (f.page as number) > 0 ? (f.page as number) : 1
      const kind = kindOfField(f)
      const byRule = leftByRule(f, kind)
      const options = (f.option_boxes ?? []).flatMap((o) => {
        const box = asBox(o)
        return box ? [{ box, label: `${f.label ?? ''}: ${o.option ?? ''}` }] : []
      })
      if (options.length) {
        for (const o of options) out.push({ page, box: o.box, kind: 'tick', label: o.label, byRule })
        continue
      }
      const box = asBox(f.box)
      if (box) out.push({ page, box, kind, label: f.label ?? '', byRule })
    }
  }
  return out
}

/** Whether the reader itself marks a field as one Assisa does not ask for. */
const leftByRule = (f: { label?: string; sensitive?: string }, kind: KeyKind) => NEVER_KINDS.includes(kind) || (f.sensitive !== undefined && f.sensitive !== 'none') || NEVER_LABEL.test(f.label ?? '')

type Place = { page?: number; box?: RawBox; cells?: RawBox[]; ticks?: Record<string, RawBox> }
type Def = { label?: string; kind?: string; place?: Place; route?: string }

/** The boxes of the form Assisa made from the reading (normalised, and each put on its spot on the
 *  page): what a customer would see. Boxes left to be written by hand have no place and are not here. */
export function placedBoxes(reading: unknown): ReadBox[] {
  const form = (reading as { form?: { fields?: Def[] } } | null)?.form
  const out: ReadBox[] = []
  for (const d of form?.fields ?? []) {
    const p = d.place
    if (!p) continue
    const page = p.page ?? 1
    const ticks = Object.entries(p.ticks ?? {}).flatMap(([option, b]) => {
      const box = asBox(b)
      return box ? [{ option, box }] : []
    })
    if (ticks.length) {
      for (const t of ticks) out.push({ page, box: t.box, kind: 'tick', label: `${d.label ?? ''}: ${t.option}` })
      continue
    }
    const box = asBox(p.box)
    if (!box) continue
    const kind = d.kind === 'date' ? 'date' : d.kind === 'money' || d.kind === 'phone' || d.kind === 'account' ? 'number' : d.kind === 'choice' ? 'tick' : p.cells?.length ? 'cells' : 'text'
    out.push({ page, box, kind, label: d.label ?? '' })
  }
  return out
}

// ── Boxes Assisa never fills, and table cells ──

/** Key boxes of these kinds are never filled by Assisa. */
const NEVER_KINDS: KeyKind[] = ['signature', 'photo', 'office']
/** A label for a BVN or NIN box: Assisa never fills those by rule (the bank's form asks for them by hand). */
const NEVER_LABEL = /\b(bvn|nin|bank verification|national identif\w*)\b/i

/** A key box Assisa never fills: a signature, a photo, the bank's own space, or a BVN or NIN. These are
 *  not misses when the reading leaves them out; the score asks only whether it wrongly asked for them. */
export const neverFill = (k: { kind: KeyKind; label: string }) => NEVER_KINDS.includes(k.kind) || NEVER_LABEL.test(k.label)

/** Which key boxes are cells in a table (a row grid that repeats): marked `table: true` by hand, or
 *  the same label with only a number changing ("Child 1: school fees", "Child 2: school fees"), at
 *  least twice, and the number is not the form's own question number at the start of the label. */
export function tableCells(keys: KeyBox[]): boolean[] {
  const pattern = (label: string) => {
    const nums: string[] = []
    const text = label.toLowerCase().replace(/\b\d+\b/g, (n, at: number) => {
      nums.push(`${at > 0 ? 'in' : 'lead'}:${n}`)
      return '#'
    })
    return { text, nums }
  }
  const groups = new Map<string, Set<string>>()
  const list = keys.map((k) => pattern(k.label))
  for (const p of list) {
    if (!p.nums.length || p.nums.some((n) => n.startsWith('lead:'))) continue
    const set = groups.get(p.text) ?? new Set()
    set.add(p.nums.join(','))
    groups.set(p.text, set)
  }
  // A pattern counts once it has been seen with two different numbers; its own boxes are the cells.
  return keys.map((k, i) => k.table === true || (list[i].nums.length > 0 && (groups.get(list[i].text)?.size ?? 0) >= 2))
}

// ── Labels ──

const STOP = new Set(['the', 'a', 'an', 'of', 'and', 'or', 'if', 'in', 'to', 'for', 'your', 'please', 'is', 'are', 'on', 'at', 'with', 'by', 'any'])

/** The words of a label for comparing: lower case, letters and digits, small joining words dropped,
 *  a plural "s" dropped. */
export function labelWords(label: string): string[] {
  return label
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .split(' ')
    .filter((w) => w && !STOP.has(w))
    .map((w) => (w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w))
}

const isNumber = (w: string) => /^\d+$/.test(w)

/** The share of the shorter label's words that the other has too (1 for one inside the other). */
function sharedShare(a: string[], b: string[]): number {
  if (!a.length || !b.length) return 0
  const set = new Set(b)
  return a.filter((w) => set.has(w)).length / Math.min(a.length, b.length)
}

/** The rule for "the label is right": a plain words comparison, not a reading of meaning.
 *   - Either label empty: nothing to contradict, so it matches.
 *   - Numbers in the two labels ("Child 1", "Child 2") must be the same, when both have any.
 *   - A tick box (`tick`: "Question: Option") is judged by its option's words alone: the same share as below.
 *   - Otherwise at least half of the shorter label's words (small joining words dropped, plurals
 *     folded) must be in the other label: "Date of birth" and "3. Date of Birth:" match; "Date" and
 *     "Date of birth" match; "Surname" and "First name" do not.
 *  Only used together with a box overlap (IoU 0.5), so a loose rule is enough: it stops a box in the
 *  right place with a plainly different label from counting as right. */
export function labelMatch(keyLabel: string, readLabel: string, tick = false): boolean {
  const ticks = (s: string) => {
    const at = s.lastIndexOf(': ')
    return at > 0 ? { head: s.slice(0, at), option: s.slice(at + 2) } : undefined
  }
  const k = ticks(keyLabel)
  const r = ticks(readLabel)
  if (tick && k && r && k.option.trim() && r.option.trim()) {
    const [a, b] = [labelWords(k.option), labelWords(r.option)]
    // A yes or no (or a very short option) says nothing alone: the question counts too.
    if (a.join('').length > 3 && b.join('').length > 3) return sharedShare(a, b) >= 0.5
    return sharedShare(a, b) >= 0.5 && (!labelWords(k.head).length || !labelWords(r.head).length || sharedShare(labelWords(k.head), labelWords(r.head)) >= 0.5)
  }
  const [a, b] = [labelWords(keyLabel), labelWords(readLabel)]
  if (!a.length || !b.length) return true
  const na = a.filter(isNumber)
  const nb = b.filter(isNumber)
  if (na.length && nb.length && na.join() !== nb.join()) return false
  return sharedShare(a, b) >= 0.5
}


// ── Matching ──

/** A reading box counts as the key box when it overlaps it at least this much (IoU) to be "placed". */
export const PLACED = 0.5
/** To be "found" at all, the boxes must at least touch like this: a little overlap, or one holding the other's middle. */
export const FOUND = 0.1

/** Whether the reader's kind of box is right for the key's. A row of letter cells may be called text, a
 *  number or a date, since the reader is not told about cells. */
export const kindRight = (key: KeyKind, read: KeyKind) => key === read || (key === 'cells' && (read === 'text' || read === 'number' || read === 'date'))

export type Pair = { key: number; read: number; iou: number; /** Overlaps enough (IoU 0.5) and its label matches (labelMatch). */ good: boolean }

/** Each key box paired with at most one reading box, and the other way round, on the same page and at
 *  least touching (FOUND). Pairs that are right (overlap and label) go first, then the closest. */
export function match(keys: KeyBox[], reads: ReadBox[]): Pair[] {
  const candidates: Pair[] = []
  keys.forEach((k, ki) =>
    reads.forEach((r, ri) => {
      if (k.page !== r.page) return
      const v = iou(k.box, r.box)
      if (v >= FOUND || (v > 0 && (holds(r.box, centre(k.box)) || holds(k.box, centre(r.box))))) candidates.push({ key: ki, read: ri, iou: v, good: v >= PLACED && labelMatch(k.label, r.label, k.kind === 'tick' && r.kind === 'tick') })
    }),
  )
  candidates.sort((a, b) => Number(b.good) - Number(a.good) || b.iou - a.iou || a.key - b.key || a.read - b.read)
  const usedKey = new Set<number>()
  const usedRead = new Set<number>()
  const pairs: Pair[] = []
  for (const c of candidates) {
    if (usedKey.has(c.key) || usedRead.has(c.read)) continue
    usedKey.add(c.key)
    usedRead.add(c.read)
    pairs.push(c)
  }
  return pairs
}

/** The length of the longest run of numbers that never goes down, picking some of them in order. */
export function longestRising(values: number[]): number {
  const tails: number[] = []
  for (const v of values) {
    let lo = 0
    let hi = tails.length
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (tails[mid] <= v) lo = mid + 1
      else hi = mid
    }
    tails[lo] = v
  }
  return tails.length
}

export type Score = {
  /** Boxes in the key, all kinds. 0 means there is no key yet (a scan to draw by hand). */
  keyCount: number
  readCount: number
  /** Key boxes that count: not a never-fill box and not a table cell. The numbers below are of these. */
  fieldKeys: number
  found: number
  /** Found, overlapping at least 0.5 (IoU) and with a matching label. */
  placed: number
  /** Overlapping at least 0.5 but with a different label (right place, wrong label, or another key box's box). */
  wrongBox: number
  /** Of the found boxes, how many the reader called the right kind. */
  kindRight: number
  /** Of the found boxes, how many sit in the right order (the longest run in key order). */
  orderRight: number
  /** Reading boxes that match no key box. */
  extras: number
  /** Table cells, scored apart. */
  table: { keys: number; found: number; placed: number; wrongBox: number }
  /** Boxes Assisa never fills: how many the key has, and how many the reading wrongly asks for or puts an answer in. */
  never: { keys: number; asked: number }
  /** Fractions of the counted key boxes (found, placed, wrongBox) or of the found boxes (kind, order). Null when there is nothing to divide. */
  rates: { found: number | null; placed: number | null; wrongBox: number | null; kind: number | null; order: number | null }
}

const rate = (n: number, of: number) => (of > 0 ? n / of : null)

/** Score a reading's boxes against a key. The key's order (as written, top to bottom by section) is
 *  the order the reader's list is compared with. */
export function scoreBoxes(keys: KeyBox[], reads: ReadBox[]): Score {
  const pairs = match(keys, reads)
  const tables = tableCells(keys)
  const never = keys.map(neverFill)
  // Which class a key box is in: never-fill first (a BVN in a table is still never filled), then table, else counted.
  const classOf = (ki: number) => (never[ki] ? 'never' : tables[ki] ? 'table' : 'field')
  const of = (c: string) => pairs.filter((p) => classOf(p.key) === c)
  const fieldPairs = of('field')
  const tablePairs = of('table')
  const neverPairs = of('never')
  const placed = fieldPairs.filter((p) => p.good).length
  const wrongBox = fieldPairs.filter((p) => !p.good && p.iou >= PLACED).length
  const right = fieldPairs.filter((p) => kindRight(keys[p.key].kind, reads[p.read].kind)).length
  const byKey = [...fieldPairs].sort((a, b) => a.key - b.key)
  const order = longestRising(byKey.map((p) => p.read))
  const fieldKeys = keys.filter((_, i) => classOf(i) === 'field').length
  const tableKeys = keys.filter((_, i) => classOf(i) === 'table').length
  return {
    keyCount: keys.length,
    readCount: reads.length,
    fieldKeys,
    found: fieldPairs.length,
    placed,
    wrongBox,
    kindRight: right,
    orderRight: order,
    // A box that sits on a never-fill or table key box is not invented.
    extras: reads.length - pairs.length,
    table: { keys: tableKeys, found: tablePairs.length, placed: tablePairs.filter((p) => p.good).length, wrongBox: tablePairs.filter((p) => !p.good && p.iou >= PLACED).length },
    never: { keys: never.filter(Boolean).length, asked: neverPairs.filter((p) => !reads[p.read].byRule).length },
    rates: { found: rate(fieldPairs.length, fieldKeys), placed: rate(placed, fieldKeys), wrongBox: rate(wrongBox, fieldKeys), kind: rate(right, fieldPairs.length), order: rate(order, fieldPairs.length) },
  }
}

/** The key's boxes in reading order: page, then top to bottom, then left to right. Used when a key is
 *  drawn up (keys.mjs); a person may reorder them by hand. */
export function inReadingOrder<T extends { page: number; box: Box }>(boxes: T[]): T[] {
  return [...boxes].sort((a, b) => a.page - b.page || a.box.y + a.box.h / 2 - (b.box.y + b.box.h / 2) || a.box.x - b.box.x)
}

// ── The caps ──

/** How many boxes the reading had before Assisa's two limits (at most 40 boxes kept, at most 30 questions
 *  for the customer), and how many each limit cut. */
export type Caps = { before: number; cutBoxes: number; cutAsked: number }

type MadeForm = { ok?: boolean; form?: { fields?: { key?: string; label?: string; question?: string }[] }; left?: { why?: string }[] }

/** Read off the form Assisa made (normalise's result). The question for the customer's name that Assisa
 *  adds to every form is not counted: it was not in the reading. */
export function capsOf(reading: unknown): Caps | undefined {
  const r = reading as MadeForm | null
  if (!r?.ok || !r.form?.fields) return undefined
  const cutBoxes = (r.left ?? []).filter((l) => /more than \d+ boxes/.test(l.why ?? '')).length
  const cutAsked = (r.left ?? []).filter((l) => /asks at most \d+ questions/.test(l.why ?? '')).length
  const ownName = (f: { key?: string; label?: string; question?: string }) => f.key === 'customerName' && f.label === 'Full name' && f.question === 'May I have your full name, please?'
  const kept = r.form.fields.filter((f) => !ownName(f)).length
  return { before: kept + cutBoxes + cutAsked, cutBoxes, cutAsked }
}

// ── Printing ──

const pct = (v: number | null) => (v === null ? '   -' : `${Math.round(v * 100)}%`.padStart(4))
const of = (n: number, d: number) => `${String(n).padStart(3)}/${String(d).padEnd(3)}`

/** One row of the printed table. */
export function row(name: string, s: Score, caps?: Caps): string {
  if (!s.keyCount) return `${name.padEnd(34)} no key yet (to draw by hand): reader listed ${s.readCount} boxes`
  return [
    name.padEnd(34),
    `found ${of(s.found, s.fieldKeys)} ${pct(s.rates.found)}`,
    `placed ${of(s.placed, s.fieldKeys)} ${pct(s.rates.placed)}`,
    `wrong box ${String(s.wrongBox).padStart(3)}`,
    `kind ${of(s.kindRight, s.found)} ${pct(s.rates.kind)}`,
    `order ${of(s.orderRight, s.found)} ${pct(s.rates.order)}`,
    `extras ${String(s.extras).padStart(3)}`,
    `| table found ${of(s.table.found, s.table.keys)} placed ${of(s.table.placed, s.table.keys)}`,
    `| never-fill asked ${String(s.never.asked).padStart(2)} of ${String(s.never.keys).padStart(2)}`,
    caps ? `| caps ${String(caps.before).padStart(3)} read, cut ${caps.cutBoxes} (40) + ${caps.cutAsked} (30)` : '| caps    -',
  ].join('  ')
}

/** The total over several forms: the counts added up. Forms with no key add nothing to the key's side. */
export function total(scores: Score[]): Score {
  const sum = (f: (s: Score) => number) => scores.reduce((n, s) => n + f(s), 0)
  // A form with no key has nothing to score: its reading boxes are not "extras".
  const keyed = scores.filter((s) => s.keyCount > 0)
  const add = (f: (s: Score) => number) => keyed.reduce((n, s) => n + f(s), 0)
  const fieldKeys = add((s) => s.fieldKeys)
  const found = add((s) => s.found)
  const placed = add((s) => s.placed)
  const wrongBox = add((s) => s.wrongBox)
  const kind = add((s) => s.kindRight)
  const order = add((s) => s.orderRight)
  return {
    keyCount: add((s) => s.keyCount),
    readCount: sum((s) => s.readCount),
    fieldKeys,
    found,
    placed,
    wrongBox,
    kindRight: kind,
    orderRight: order,
    extras: add((s) => s.extras),
    table: { keys: add((s) => s.table.keys), found: add((s) => s.table.found), placed: add((s) => s.table.placed), wrongBox: add((s) => s.table.wrongBox) },
    never: { keys: add((s) => s.never.keys), asked: add((s) => s.never.asked) },
    rates: { found: rate(found, fieldKeys), placed: rate(placed, fieldKeys), wrongBox: rate(wrongBox, fieldKeys), kind: rate(kind, found), order: rate(order, found) },
  }
}

/** The caps added up over several forms. */
export const totalCaps = (list: (Caps | undefined)[]): Caps => list.reduce<Caps>((t, c) => (c ? { before: t.before + c.before, cutBoxes: t.cutBoxes + c.cutBoxes, cutAsked: t.cutAsked + c.cutAsked } : t), { before: 0, cutBoxes: 0, cutAsked: 0 })
