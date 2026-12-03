// Scoring a saved reading against its answer key: how many of the boxes on the form did the reader
// find, did it put them in the right place, call them the right kind of box, list them in the right
// order, and how many boxes did it invent. Pure functions on saved data: free, and never calls the
// reader.

import { centre, holds, iou, type Box } from './geometry.ts'

/** The kinds of box an answer key names. "cells" is a row of letter cells; "office" is for the bank's use. */
export const KEY_KINDS = ['text', 'date', 'number', 'cells', 'tick', 'signature', 'photo', 'office'] as const
export type KeyKind = (typeof KEY_KINDS)[number]

/** One box on the real form. Its rectangle is in fractions of the page from its top left corner. */
export type KeyBox = { id: string; page: number; box: Box; kind: KeyKind; label: string; group?: string; section?: string; source?: string }

/** The answer key for one form. `checked` stays false until a person has looked at every box. */
export type Key = { form: string; units: string; checked: boolean; note?: string; pages?: { w: number; h: number }[]; boxes: KeyBox[] }

/** A box the reader found, in the order it listed them. */
export type ReadBox = { page: number; box: Box; kind: KeyKind; label: string }

// ── The reading's boxes ──

type RawBox = { x?: number; y?: number; w?: number; h?: number }
type RawField = { label?: string; kind?: string; who_fills?: string; page?: number; box?: RawBox | null; option_boxes?: (RawBox & { option?: string })[] }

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
      const options = (f.option_boxes ?? []).flatMap((o) => {
        const box = asBox(o)
        return box ? [{ box, label: `${f.label ?? ''}: ${o.option ?? ''}` }] : []
      })
      if (options.length) {
        for (const o of options) out.push({ page, box: o.box, kind: 'tick', label: o.label })
        continue
      }
      const box = asBox(f.box)
      if (box) out.push({ page, box, kind, label: f.label ?? '' })
    }
  }
  return out
}

type Place = { page?: number; box?: RawBox; cells?: RawBox[]; ticks?: Record<string, RawBox> }
type Def = { label?: string; kind?: string; place?: Place }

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

// ── Matching ──

/** A reading box counts as the key box when it overlaps it at least this much (IoU) to be "placed". */
export const PLACED = 0.5
/** To be "found" at all, the boxes must at least touch like this: a little overlap, or one holding the other's middle. */
export const FOUND = 0.1

/** Whether the reader's kind of box is right for the key's. A row of letter cells may be called text, a
 *  number or a date, since the reader is not told about cells. */
export const kindRight = (key: KeyKind, read: KeyKind) => key === read || (key === 'cells' && (read === 'text' || read === 'number' || read === 'date'))

export type Pair = { key: number; read: number; iou: number }

/** Each key box paired with at most one reading box, and the other way round: the closest pairs first
 *  (greatest IoU), on the same page, and at least touching (FOUND). */
export function match(keys: KeyBox[], reads: ReadBox[]): Pair[] {
  const candidates: Pair[] = []
  keys.forEach((k, ki) =>
    reads.forEach((r, ri) => {
      if (k.page !== r.page) return
      const v = iou(k.box, r.box)
      if (v >= FOUND || (v > 0 && (holds(r.box, centre(k.box)) || holds(k.box, centre(r.box))))) candidates.push({ key: ki, read: ri, iou: v })
    }),
  )
  candidates.sort((a, b) => b.iou - a.iou || a.key - b.key || a.read - b.read)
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
  /** Boxes in the key. 0 means there is no key yet (a scan to draw by hand). */
  keyCount: number
  readCount: number
  found: number
  placed: number
  /** Of the found boxes, how many the reader called the right kind. */
  kindRight: number
  /** Of the found boxes, how many sit in the right order (the longest run in key order). */
  orderRight: number
  /** Reading boxes that match no key box. */
  extras: number
  /** Fractions of the key (found, placed) or of the found boxes (kind, order). Null when there is nothing to divide. */
  rates: { found: number | null; placed: number | null; kind: number | null; order: number | null }
}

const rate = (n: number, of: number) => (of > 0 ? n / of : null)

/** Score a reading's boxes against a key. The key's order (as written, top to bottom by section) is
 *  the order the reader's list is compared with. */
export function scoreBoxes(keys: KeyBox[], reads: ReadBox[]): Score {
  const pairs = match(keys, reads)
  const placed = pairs.filter((p) => p.iou >= PLACED).length
  const right = pairs.filter((p) => kindRight(keys[p.key].kind, reads[p.read].kind)).length
  const byKey = [...pairs].sort((a, b) => a.key - b.key)
  const order = longestRising(byKey.map((p) => p.read))
  return {
    keyCount: keys.length,
    readCount: reads.length,
    found: pairs.length,
    placed,
    kindRight: right,
    orderRight: order,
    extras: reads.length - pairs.length,
    rates: { found: rate(pairs.length, keys.length), placed: rate(placed, keys.length), kind: rate(right, pairs.length), order: rate(order, pairs.length) },
  }
}

/** The key's boxes in reading order: page, then top to bottom, then left to right. Used when a key is
 *  drawn up (keys.mjs); a person may reorder them by hand. */
export function inReadingOrder<T extends { page: number; box: Box }>(boxes: T[]): T[] {
  return [...boxes].sort((a, b) => a.page - b.page || a.box.y + a.box.h / 2 - (b.box.y + b.box.h / 2) || a.box.x - b.box.x)
}

const pct = (v: number | null) => (v === null ? '   -' : `${Math.round(v * 100)}%`.padStart(4))

/** One row of the printed table. */
export function row(name: string, s: Score): string {
  if (!s.keyCount) return `${name.padEnd(34)} no key yet (to draw by hand): reader listed ${s.readCount} boxes`
  const of = (n: number, d: number) => `${String(n).padStart(3)}/${String(d).padEnd(3)}`
  return [name.padEnd(34), `found ${of(s.found, s.keyCount)} ${pct(s.rates.found)}`, `placed ${of(s.placed, s.keyCount)} ${pct(s.rates.placed)}`, `kind ${of(s.kindRight, s.found)} ${pct(s.rates.kind)}`, `order ${of(s.orderRight, s.found)} ${pct(s.rates.order)}`, `extras ${String(s.extras).padStart(3)}`].join('  ')
}

/** The total over several forms: the counts added up. Forms with no key add nothing to the key's side. */
export function total(scores: Score[]): Score {
  const sum = (f: (s: Score) => number) => scores.reduce((n, s) => n + f(s), 0)
  // A form with no key has nothing to score: its reading boxes are not "extras".
  const keyed = scores.filter((s) => s.keyCount > 0)
  const add = (f: (s: Score) => number) => keyed.reduce((n, s) => n + f(s), 0)
  const keyCount = add((s) => s.keyCount)
  const found = add((s) => s.found)
  const placed = add((s) => s.placed)
  const kind = add((s) => s.kindRight)
  const order = add((s) => s.orderRight)
  return {
    keyCount,
    readCount: sum((s) => s.readCount),
    found,
    placed,
    kindRight: kind,
    orderRight: order,
    extras: add((s) => s.extras),
    rates: { found: rate(found, keyCount), placed: rate(placed, keyCount), kind: rate(kind, found), order: rate(order, found) },
  }
}
