// Drafting answer-key boxes for a typed PDF from what its file says for free: the lines and rectangles
// it draws, the dots it types as lines, and where each printed word is. It is a first draft for a person
// to correct by eye on the overlay pictures, never the truth: every key made here says "checked": false.
//
// Everything here is in points on the page (72 to the inch), from its top left corner; the result is
// in fractions of the page, the unit of the key.

import { tidy, type Box } from './geometry.ts'
import { inReadingOrder, type KeyBox, type KeyKind } from './score.ts'

export type Rect = { x: number; y: number; w: number; h: number; filled: boolean; stroked: boolean; /** Filled with a dark colour (a heading bar, not a place to write). */ dark: boolean }
export type HLine = { x0: number; x1: number; y: number }
export type VLine = { x: number; y0: number; y1: number }
export type Word = { text: string; x: number; y: number; w: number; h: number }
export type Shapes = { rects: Rect[]; hlines: HLine[]; vlines: VLine[]; runs: { x: number; y: number; w: number; h: number }[]; words: Word[] }
export type Draft = { kind: KeyKind; x: number; y: number; w: number; h: number; source: string }

/** How tall a writing space above a line is taken to be. */
const LINE_SPACE = 13
const near = (a: number, b: number, tol: number) => Math.abs(a - b) <= tol

/** Squares this size are tick boxes (or letter cells when they stand in a row). */
const isSquare = (r: { w: number; h: number }) => r.w >= 6 && r.h >= 6 && r.w <= 26 && r.h <= 26 && Math.abs(r.w - r.h) <= Math.max(r.w, r.h) * 0.3
/** A cell of a row of letter cells: small, and taller than a line of print. */
const isCell = (r: { w: number; h: number }) => r.w >= 6 && r.w <= 40 && r.h >= 8 && r.h <= 40

/** The words (a row of them, left to right) just before a box on its own line, else the row of words just above it. */
export function labelFor(box: { x: number; y: number; w: number; h: number }, words: Word[]): string {
  const midY = box.y + box.h / 2
  const onRow = words.filter((w) => w.y - 2 <= midY && w.y + w.h + 2 >= midY && w.x + w.w <= box.x + 2).sort((a, b) => b.x + b.w - (a.x + a.w))
  if (onRow.length) {
    const chain = [onRow[0]]
    for (const w of onRow.slice(1)) {
      const last = chain[chain.length - 1]
      if (last.x - (w.x + w.w) <= Math.max(last.h, 8) * 2 && chain.length < 8) chain.push(w)
      else break
    }
    return chain.reverse().map((w) => w.text).join(' ').slice(0, 80)
  }
  const above = words
    .filter((w) => w.y + w.h <= box.y + 3 && w.y + w.h >= box.y - 32 && w.x < box.x + box.w && w.x + w.w > box.x - 4)
    .sort((a, b) => b.y + b.h - (a.y + a.h) || a.x - b.x)
  if (!above.length) return ''
  const row = above.filter((w) => near(w.y + w.h, above[0].y + above[0].h, 3)).sort((a, b) => a.x - b.x)
  return row.map((w) => w.text).join(' ').slice(0, 80)
}

/** A guess at the kind of box, from its label and its shape. Only a guess: a person corrects it. */
export function kindFrom(label: string, base: KeyKind): KeyKind {
  if (base === 'tick' || base === 'cells') return base
  if (/office|official|bank use|for use/i.test(label)) return 'office'
  if (/signature|signed|thumb/i.test(label)) return 'signature'
  if (/photo|passport/i.test(label)) return 'photo'
  if (/date|dob|birth|dd\/mm|day\b/i.test(label)) return 'date'
  if (/phone|mobile|telephone|tel\b|account (no|number)|amount|bvn|nin\b|number|no\.|code/i.test(label)) return 'number'
  return base
}

/** Boxes drafted from a page's shapes, as fractions of the page, in reading order. */
export function draftPage(page: { w: number; h: number }, s: Shapes, pageNumber: number, idStart = 1): KeyBox[] {
  const drafts: Draft[] = []
  const inside = (outer: { x: number; y: number; w: number; h: number }, inner: { x: number; y: number; w: number; h: number }) => inner.x >= outer.x - 1 && inner.y >= outer.y - 1 && inner.x + inner.w <= outer.x + outer.w + 1 && inner.y + inner.h <= outer.y + outer.h + 1
  const overlapsAny = (b: { x: number; y: number; w: number; h: number }, list: { x: number; y: number; w: number; h: number }[]) => list.some((o) => Math.min(b.x + b.w, o.x + o.w) - Math.max(b.x, o.x) > 2 && Math.min(b.y + b.h, o.y + o.h) - Math.max(b.y, o.y) > 2)

  // The same rectangle drawn twice (a fill and then an outline) is one.
  const once = s.rects.filter((r, i) => !r.dark && r.w >= 5 && r.h >= 5 && s.rects.findIndex((o) => near(o.x, r.x, 0.8) && near(o.y, r.y, 0.8) && near(o.w, r.w, 0.8) && near(o.h, r.h, 0.8)) === i)
  // A wide box crossed by upright lines is a row of a table: its cells, one by one.
  const rects = once.flatMap((r): Rect[] => {
    if (r.w < 60 || r.h < 8) return [r]
    const cuts = s.vlines.filter((v) => v.x > r.x + 4 && v.x < r.x + r.w - 4 && v.y0 <= r.y + r.h * 0.25 && v.y1 >= r.y + r.h * 0.75 && v.y1 - v.y0 <= r.h + 6).map((v) => v.x).sort((a, b) => a - b)
    const edges = [r.x, ...cuts.filter((x, i) => i === 0 || x - cuts[i - 1] > 3), r.x + r.w]
    if (edges.length === 2) return [r]
    return edges.slice(1).map((x, i) => ({ ...r, x: edges[i], w: x - edges[i] }))
  }).filter((r) => r.w < page.w * 0.95)

  // 0. Rows of letter cells drawn as upright dividers: the same height, evenly spaced.
  const combs: { x: number; y: number; w: number; h: number }[] = []
  const dividers = s.vlines.filter((v) => v.y1 - v.y0 >= 8 && v.y1 - v.y0 <= 40).sort((a, b) => a.y0 - b.y0 || a.x - b.x)
  const used = new Set<VLine>()
  for (const start of dividers) {
    if (used.has(start)) continue
    const run = [start]
    for (const v of dividers) {
      const last = run[run.length - 1]
      if (v === start || used.has(v) || !near(v.y0, start.y0, 1.5) || !near(v.y1, start.y1, 1.5) || v.x <= last.x + 2) continue
      const gap = v.x - last.x
      const step = run.length > 1 ? last.x - run[run.length - 2].x : gap
      if (gap <= 40 && near(gap, step, Math.max(2.5, step * 0.25))) run.push(v)
    }
    if (run.length >= 5) {
      run.forEach((v) => used.add(v))
      const last = run[run.length - 1]
      const comb = { x: start.x, y: start.y0, w: last.x - start.x, h: start.y1 - start.y0 }
      combs.push(comb)
      drafts.push({ kind: 'cells', ...comb, source: `row of ${run.length - 1} cells drawn as dividers in the file` })
    }
  }
  const inComb = (b: { x: number; y: number; w: number; h: number }) => combs.some((c) => inside({ x: c.x - 22, y: c.y - 2, w: c.w + 44, h: c.h + 4 }, b))
  // 1. Rows of letter cells: small boxes side by side on one line, touching or nearly.
  const cellish = rects.filter((r) => isCell(r) && !inComb(r)).sort((a, b) => a.y - b.y || a.x - b.x)
  const taken = new Set<Rect>()
  for (const start of cellish) {
    if (taken.has(start)) continue
    const row = [start]
    for (const r of cellish) {
      const last = row[row.length - 1]
      if (r === start || taken.has(r) || r.x < last.x + last.w - 1.5 || !near(r.y, start.y, 2) || !near(r.h, start.h, 2)) continue
      if (r.x - (last.x + last.w) <= 3 && near(r.w, last.w, Math.max(4, last.w * 0.35))) row.push(r)
    }
    if (row.length >= 4) {
      row.forEach((r) => taken.add(r))
      const last = row[row.length - 1]
      drafts.push({ kind: 'cells', x: start.x, y: start.y, w: last.x + last.w - start.x, h: start.h, source: `row of ${row.length} cells drawn in the file` })
    }
  }
  // 2. Tick squares: one on its own.
  for (const r of rects) {
    if (taken.has(r) || !isSquare(r) || inComb(r)) continue
    taken.add(r)
    drafts.push({ kind: 'tick', x: r.x, y: r.y, w: r.w, h: r.h, source: 'square drawn in the file' })
  }
  // 3. Other boxes of a size to write in, that are not just a cell of printed words or a frame round others.
  for (const r of rects) {
    if (taken.has(r) || inComb(r) || r.w < 25 || r.h < 8 || r.h > 70) continue
    if (rects.some((o) => o !== r && taken.has(o) && inside(r, o))) continue
    const printed = s.words.filter((w) => w.x + w.w / 2 >= r.x && w.x + w.w / 2 <= r.x + r.w && w.y + w.h / 2 >= r.y && w.y + w.h / 2 <= r.y + r.h)
    if (printed.reduce((n, w) => n + w.w * w.h, 0) > r.w * r.h * 0.2) continue
    drafts.push({ kind: 'text', x: r.x, y: r.y, w: r.w, h: r.h, source: 'rectangle drawn in the file' })
  }
  // 4. Lines to write on: a horizontal line that is not the edge of a box or a table row.
  const merged: HLine[] = []
  for (const l of [...s.hlines].sort((a, b) => a.y - b.y || a.x0 - b.x0)) {
    const last = merged[merged.length - 1]
    if (last && near(last.y, l.y, 1.2) && l.x0 - last.x1 <= 6) last.x1 = Math.max(last.x1, l.x1)
    else merged.push({ ...l })
  }
  const kept = drafts.filter((d) => d.kind === 'text' || d.kind === 'cells')
  for (const l of merged) {
    if (l.x1 - l.x0 < 40) continue
    const crossing = s.vlines.filter((v) => v.y0 - 2 <= l.y && v.y1 + 2 >= l.y && v.x >= l.x0 - 2 && v.x <= l.x1 + 2 && v.y1 - v.y0 > 12).length
    if (crossing >= 3) continue
    if (combs.some((c) => (near(c.y, l.y, 2) || near(c.y + c.h, l.y, 2)) && l.x1 > c.x - 2 && l.x0 < c.x + c.w + 2)) continue
    if (rects.some((r) => (near(r.y, l.y, 2) || near(r.y + r.h, l.y, 2)) && Math.min(r.x + r.w, l.x1) - Math.max(r.x, l.x0) >= (l.x1 - l.x0) * 0.7)) continue
    const box = { x: l.x0, y: l.y - LINE_SPACE, w: l.x1 - l.x0, h: LINE_SPACE }
    if (overlapsAny(box, kept)) continue
    drafts.push({ kind: 'text', ...box, source: 'line drawn in the file' })
  }
  // 5. Dots typed as a line ("DATE: ……………"): runs on one row, joined.
  const dotted: { x: number; y: number; w: number; h: number }[] = []
  for (const r of [...s.runs].sort((a, b) => a.y - b.y || a.x - b.x)) {
    const last = dotted[dotted.length - 1]
    if (last && near(last.y, r.y, 3) && r.x - (last.x + last.w) <= 12) last.w = r.x + r.w - last.x
    else dotted.push({ ...r })
  }
  const written = drafts.map((d) => ({ x: d.x, y: d.y, w: d.w, h: d.h }))
  for (const d of dotted) {
    if (d.w < 30 || overlapsAny(d, written)) continue
    drafts.push({ kind: 'text', x: d.x, y: d.y, w: d.w, h: d.h, source: 'dots typed as a line' })
  }

  const boxes = drafts.map((d) => {
    const label = labelFor(d, s.words)
    return { page: pageNumber, box: tidy({ x: d.x / page.w, y: d.y / page.h, w: d.w / page.w, h: d.h / page.h }) as Box, kind: kindFrom(label, d.kind), label, source: `draft: ${d.source}` }
  })
  return inReadingOrder(boxes).map((b, i) => ({ id: `p${pageNumber}-${idStart + i}`, ...b }))
}
