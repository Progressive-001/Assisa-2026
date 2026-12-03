// Label first: where each box goes on a typed PDF's page, found from the page's own print.
//
// 1. The label: the box's printed words are looked for among the page's words (whole runs first, case,
//    spacing and colons folded). A label printed twice is taken in reading order: the kth box with that
//    label takes the kth one printed.
// 2. The write space, by what is drawn, in this order: right of the label on its line (letter cells,
//    dotted leader, a box, or the rule under it), then below the label, then above it (a label printed
//    under its box), and only when nothing at all is drawn, the empty gap right of the label.
//    A vertical rule right after a label is the edge of the label's own cell: the space is the next cell.
//    The space stops at the next printed word, rule or tick square, is as tall as the band between the
//    rules above and below, and never covers a printed word or the label itself.
// 3. A column heading over ruled rows ("Item 3" over the "Item" column): the heading's column, row 3.
// 4. Ticks: the square nearest the option's words on its line; a lone square beside its own label.
// 5. A label not found: no place. The reading's own box is never used.
// Pure functions of the page's words, spots and rules: no pixels, no services.

import type { Box } from '../../types.ts'
import {
  copies,
  find,
  MARK,
  overlap,
  placesOn,
  put,
  reach,
  squareBy,
  textLines,
  TICKED,
  ticks,
  union,
  words,
  anchor,
  type Found,
  type Hit,
  type Layout,
  type Spot,
  type Word,
} from './layout.ts'

const r4 = (n: number) => Math.round(n * 10000) / 10000
/** The tallest a one-line write space is (a page's height as 1): a band taller than this is cut to it, at its foot. */
const CAP = 0.05
/** A rule this close after a label is its own cell's edge, not the start of its answer. */
const CELL_EDGE = 0.035
/** The narrowest write space worth having (a page's width as 1). */
const NARROW = 0.02
/** The narrowest empty gap that is used when nothing is drawn. */
const GAP = 0.06

type Span = { x0: number; x1: number; y0: number; y1: number }
const right = (b: Box) => b.x + b.w
const bottom = (b: Box) => b.y + b.h
const cover = (a0: number, a1: number, b0: number, b1: number) => Math.min(a1, b1) - Math.max(a0, b0)
const boxOf = (s: Span): Box => ({ x: r4(s.x0), y: r4(s.y0), w: r4(s.x1 - s.x0), h: r4(s.y1 - s.y0) })
const inside = (a: Box, b: Box, tol = 0.004) => a.x >= b.x - tol && a.y >= b.y - tol && right(a) <= right(b) + tol && bottom(a) <= bottom(b) + tol
const touch = (a: Box, b: Box) => cover(a.x, right(a), b.x, right(b)) > 0 && cover(a.y, bottom(a), b.y, bottom(b)) > 0
/** How much of the smaller box is covered by the other (0 to 1). */
const shared = (a: Box, b: Box) => overlap(a, b)

/** A drawn box that holds printed words other than the label's own (a section bar with its title, a panel): no place to write. */
function holdsWords(page: Page, box: Box, skip: Box[]): boolean {
  return wordsIn(page, box, skip, 0.5).length > 0
}

/** A thing drawn to write in, found right of, below or above a label. */
type Thing = { kind: 'comb' | 'dots' | 'line' | 'box'; box: Box; spot?: Spot; /** Leader dots on the way to this box. */ lead?: Box }

/** Everything about a page the rule needs, worked out once. */
type Page = {
  words: Word[]
  lines: ReturnType<typeof textLines>
  ratio: number
  /** Horizontal and vertical drawn edges: rules, and the sides of frames and boxes. */
  hs: Span[]
  vs: Span[]
  /** Drawn boxes that are places to write (not frames round other things). */
  boxes: Box[]
  /** Spots with the small drawn squares added as tick squares. */
  spots: Spot[]
  things: Thing[]
}

const isSquare = (b: Box, ratio: number) => b.w >= 0.012 && b.w <= 0.04 && b.h * ratio >= 0.012 && b.h * ratio <= 0.04 && b.w / (b.h * ratio) >= 0.7 && b.w / (b.h * ratio) <= 1.4

export function pageOf(layout: Layout, ratio: number): Page {
  const rules = layout.rules ?? []
  const hs: Span[] = []
  const vs: Span[] = []
  const rects: Box[] = []
  const squares: Box[] = []
  for (const { kind, box: b } of rules) {
    if (kind === 'h') hs.push({ x0: b.x, x1: right(b), y0: b.y, y1: bottom(b) })
    else if (kind === 'v') vs.push({ x0: b.x, x1: right(b), y0: b.y, y1: bottom(b) })
    else if (isSquare(b, ratio)) squares.push(b)
    else if (b.w >= 0.05) {
      rects.push(b)
      const t = 0.002
      hs.push({ x0: b.x, x1: right(b), y0: b.y, y1: b.y + t }, { x0: b.x, x1: right(b), y0: bottom(b) - t, y1: bottom(b) })
      vs.push({ x0: b.x, x1: b.x + t, y0: b.y, y1: bottom(b) }, { x0: right(b) - t, x1: right(b), y0: b.y, y1: bottom(b) })
    }
  }
  const lines = textLines(layout.words, ratio)
  const groups = lines.map((l) => union(l.parts.map((p) => p.box)))
  // A frame round several labels or squares is no place to write: only a box with at most one text in it.
  const boxes = rects.filter((r) => groups.filter((g) => inside(g, r)).length < 2 && squares.filter((s) => inside(s, r)).length < 2)

  // Small drawn squares are tick squares too, when the picture found none there.
  const spots = [...layout.spots]
  // (Not squares side by side: those are letter cells.)
  const cell = (s: Box) => squares.some((o) => o !== s && Math.abs(o.y - s.y) < s.h * 0.3 && Math.abs(Math.abs(o.x - s.x) - s.w) <= 0.012 + s.w * 0.4)
  for (const s of squares) if (!cell(s) && !spots.some((o) => o.kind === 'tick' && shared(o.box, s) > 0.5)) spots.push({ kind: 'tick', box: s })

  const { places, leader } = placesOn(spots, layout.words)
  const things: Thing[] = []
  const used = new Set<Spot>()
  for (const b of boxes) {
    const twin = places.find((s) => s.kind === 'box' && shared(s.box, b) > 0.6)
    if (twin) used.add(twin)
    const dots = twin && leader.get(twin)
    things.push({ kind: 'box', box: b, ...(twin ? { spot: twin } : {}), ...(dots ? { lead: dots.box } : {}) })
  }
  const onRule = (s: Spot) => hs.some((e) => Math.abs(bottom(s.box) - e.y0) <= 0.014 && cover(s.box.x, right(s.box), e.x0, e.x1) > s.box.w * 0.5)
  for (const s of places) {
    if (used.has(s)) continue
    const lead = leader.get(s)
    const on = lead ? { lead: lead.box } : {}
    if (s.kind === 'comb') things.push({ kind: 'comb', box: s.box, spot: s })
    else if (s.kind === 'line' && s.dots) things.push({ kind: 'dots', box: s.box, spot: s })
    // A line the picture found where the drawing has none (a printed line of underscores), or one at the end of leader dots.
    else if (s.kind === 'line' && (lead || !onRule(s))) things.push({ kind: 'line', box: s.box, spot: s, ...on })
    else if (s.kind === 'box' && (lead || !rects.some((r) => shared(s.box, r) > 0.5))) things.push({ kind: 'box', box: s.box, spot: s, ...on })
  }
  return { words: layout.words, lines, ratio, hs, vs, boxes, spots, things }
}

// ── What stops a write space ──

/** Printed words that overlap this stretch of the page (not the label's own, and not a currency mark). */
function wordsIn(page: Page, area: Box, skip: Box[] = [], frac = 0.3): Word[] {
  return page.words.filter((w) => {
    if (MARK.test(w.text.trim())) return false
    if (skip.some((s) => inside(w.box, s, 0.003))) return false
    return cover(w.box.x, right(w.box), area.x, right(area)) > 0 && cover(w.box.y, bottom(w.box), area.y, bottom(area)) >= Math.min(w.box.h, area.h) * frac
  })
}

/** Cut a write space so it covers no printed word. A word on or beside the label's line cuts it across (the
 *  part before the word, or after it). A word above or below the label's line (another row's print) cuts it
 *  from the top or the bottom. Whichever leaves the most to write in. */
function clip(box: Box, page: Page, skip: Box[], lb?: Box): Box | undefined {
  let b = box
  for (let n = 0; n < 12; n++) {
    const hit = wordsIn(page, b, skip).sort((p, q) => p.box.x - q.box.x)[0]
    if (!hit) return b
    const w = hit.box
    const options: { box: Box; score: number }[] = []
    const before = w.x - 0.005 - b.x
    const after = right(b) - (right(w) + 0.004)
    if (before >= NARROW) options.push({ box: { ...b, w: r4(before) }, score: before * b.h })
    if (after >= NARROW) options.push({ box: { ...b, x: r4(right(w) + 0.004), w: r4(after) }, score: after * b.h })
    if (lb) {
      const line = lineOf(lb)
      // Above the label's line: start below the word. Below it: stop above the word.
      if (bottom(w) <= lb.y + lb.h * 0.4) {
        const top = bottom(w) + 0.002
        if (bottom(b) - top >= lb.h) options.push({ box: { ...b, y: r4(top), h: r4(bottom(b) - top) }, score: b.w * (bottom(b) - top) * 1.5 })
      } else if (w.y >= line.y1 - lb.h * 0.4) {
        const end = w.y - 0.002
        if (end - b.y >= lb.h) options.push({ box: { ...b, h: r4(end - b.y) }, score: b.w * (end - b.y) })
      }
    }
    const best = options.sort((p, q) => q.score - p.score)[0]
    if (!best) return undefined
    b = best.box
  }
  return b
}

/** A tick square or printed word on a line that stops the writing, after `from`. */
function stopAt(page: Page, line: { y0: number; y1: number }, from: number, skip: Box[]): number {
  let stop = 0.97
  for (const w of wordsIn(page, { x: from, y: line.y0, w: 1 - from, h: line.y1 - line.y0 }, skip, 0.55)) if (w.box.x >= from - 0.002) stop = Math.min(stop, w.box.x - 0.006)
  for (const s of page.spots) if (s.kind === 'tick' && s.box.x >= from - 0.002 && cover(s.box.y, bottom(s.box), line.y0, line.y1) >= Math.min(s.box.h, line.y1 - line.y0) * 0.4) stop = Math.min(stop, s.box.x - 0.008)
  return stop
}

/** The nearest vertical rule or frame side on a line after x. */
function sideAfter(page: Page, line: { y0: number; y1: number }, x: number): Span | undefined {
  return page.vs.filter((v) => v.x0 >= x && v.y0 <= (line.y0 + line.y1) / 2 && v.y1 >= (line.y0 + line.y1) / 2).sort((a, b) => a.x0 - b.x0)[0]
}

/** The rules above and below a stretch of a line: the band to write in. Undefined sides are not drawn. */
function bandAt(page: Page, lb: Box, x0: number, x1: number): { top?: Span; bot?: Span } {
  const need = Math.max(0.02, (x1 - x0) * 0.5)
  const covers = (e: Span) => cover(e.x0, e.x1, x0, x1) >= need
  const top = page.hs.filter((e) => e.y1 <= lb.y + lb.h * 0.5 && covers(e)).sort((a, b) => b.y1 - a.y1)[0]
  const bot = page.hs.filter((e) => e.y0 >= lb.y + lb.h * 0.7 && covers(e)).sort((a, b) => a.y0 - b.y0)[0]
  return { top, bot }
}

// ── Where each label is ──

type Found_ = { f: Found; hits: Hit[]; row?: number; k: number; heading: boolean }

/** A column heading over ruled rows: its column, and the rows under it (the cells, top to bottom). */
export function gridOf(page: Page, h: Box): { x0: number; x1: number; rows: Box[] } | undefined {
  const cy = h.y + h.h / 2
  const around = page.vs.filter((v) => v.y0 <= cy + 0.004 && v.y1 >= cy - 0.004)
  const left = around.filter((v) => v.x0 <= h.x + h.w / 2).sort((a, b) => b.x0 - a.x0)[0]
  const rightSide = around.filter((v) => v.x1 >= h.x + h.w / 2).sort((a, b) => a.x1 - b.x1)[0]
  if (!left || !rightSide) return undefined
  const x0 = left.x1
  const x1 = rightSide.x0
  if (x1 - x0 < 0.04 || x1 - x0 > 0.7) return undefined
  const under = page.hs.filter((e) => e.y0 >= bottom(h) - 0.002 && cover(e.x0, e.x1, x0, x1) >= (x1 - x0) * 0.6).sort((a, b) => a.y0 - b.y0)
  const edges: Span[] = []
  for (const e of under) if (!edges.length || e.y0 - edges[edges.length - 1].y1 > 0.008) edges.push(e)
  // The rule just under the heading closes the heading's own row; if there is none, the rows start at the heading.
  const rows: Box[] = []
  let top = edges.length && edges[0].y0 - bottom(h) <= 0.03 ? edges[0].y1 : bottom(h) + 0.002
  for (const e of edges.slice(edges.length && edges[0].y0 - bottom(h) <= 0.03 ? 1 : 0)) {
    const cell = { x: r4(x0), y: r4(top), w: r4(x1 - x0), h: r4(e.y0 - top) }
    const prev = rows[rows.length - 1]
    if (cell.h < 0.012 || cell.h > 0.08 || (prev && (cell.h > prev.h * 1.8 || cell.h < prev.h / 1.8))) break
    // The column's sides go on down beside the row, as the sides of a table do.
    const side = (x: number) => page.vs.some((v) => Math.abs((v.x0 + v.x1) / 2 - x) <= 0.006 && cover(v.y0, v.y1, cell.y, cell.y + cell.h) >= cell.h * 0.6)
    if (!side(x0) || !side(x1)) break
    // A row with printing in it is no longer part of the rows.
    if (wordsIn(page, cell).length) break
    rows.push(cell)
    top = e.y1
  }
  return rows.length >= 2 ? { x0, x1, rows } : undefined
}

/** Reading order: top to bottom, then left to right (a line's words share a row). */
const inOrder = (a: Hit, b: Hit) => (Math.abs(a.box.y - b.box.y) < Math.min(a.box.h, b.box.h) * 0.6 ? a.box.x - b.box.x : a.box.y - b.box.y)

/** The label's places on the page, the plainest first: a printed word or phrase of its own, a line of its own, then any run
 *  that starts with these words. Only the plainest are kept when there are enough of them for every box with this label. */
function plainest(hits: Hit[], boxes: number): Hit[] {
  for (const keep of [(h: Hit) => h.exact && h.whole, (h: Hit) => h.exact, (h: Hit) => h.whole]) {
    const some = hits.filter(keep)
    if (some.length >= boxes) return some
  }
  return hits
}

/** A printed label and its row number: "item 3" is "item" and 3. */
function numbered(text: string): { head: string; n: number } | undefined {
  const m = /^(.*\S)\s+(\d{1,2})$/.exec(words(text))
  return m ? { head: m[1], n: Number(m[2]) } : undefined
}

const labelOf = (f: Found) => words(f.printed_text || f.label)

// ── The write space for one label ──

type Place = { box: Box; thing?: Thing }

/** The line a label is printed on, with a little room. */
const lineOf = (lb: Box) => ({ y0: lb.y - lb.h * 0.4, y1: bottom(lb) + lb.h * 0.4 })

/** A box with the label printed inside it: write after the label if there is room beside it, else under it. */
function insideBox(page: Page, lb: Box, taken: Set<Thing>): Place | undefined {
  const hit = page.things
    .filter((t) => t.kind === 'box' && !taken.has(t) && inside(lb, t.box, 0.004))
    .sort((a, b) => a.box.w * a.box.h - b.box.w * b.box.h)[0]
  if (!hit) return undefined
  const box = hit.box
  const after = right(lb) + 0.006
  // The label's own corner: a box much wider than its label, with the label at its left.
  if (right(box) - after >= box.w * 0.4 && right(box) - after >= 0.04) return { box: boxOf({ x0: after, x1: right(box) - 0.003, y0: box.y + 0.003, y1: bottom(box) - 0.003 }), thing: hit }
  if (bottom(box) - bottom(lb) > lb.h) return { box: boxOf({ x0: box.x + 0.003, x1: right(box) - 0.003, y0: bottom(lb) + 0.002, y1: bottom(box) - 0.003 }), thing: hit }
  return undefined
}

/** Right of the label on its line: what is drawn there. */
function rightOf(page: Page, lb: Box, skip: Box[], free: (b: Box) => boolean, taken: Set<Thing>): Place | undefined {
  const line = lineOf(lb)
  const cy = lb.y + lb.h / 2
  let xs = right(lb) + 0.005
  // A rule right after the label is its cell's edge: the answer is in the next cell.
  const edge = page.vs.filter((v) => v.x0 >= right(lb) - 0.002 && v.y0 <= cy && v.y1 >= cy).sort((a, b) => a.x0 - b.x0)[0]
  const cell = !!edge && edge.x0 - right(lb) <= CELL_EDGE

  // 1. Letter cells, leader dots, a box or a line, the nearest first.
  const thingFrom = (from: number) => {
    const stopHere = stopAt(page, line, from - 0.004, skip)
    return page.things
      .filter((t) => !taken.has(t) && t.box.x >= from - 0.006 && (t.lead ?? t.box).x < stopHere - 0.002 && !holdsWords(page, t.box, skip))
      // (A box at the end of leader dots is reached through the dots or by itself, whichever is on the label's line.)
      .filter((t) => [t.box, t.lead].some((b) => b && reach(lb, b, page.ratio)?.how === 'row'))
      .sort((a, b) => (a.lead ?? a.box).x - (b.lead ?? b.box).x)[0]
  }
  // (Letter cells that start right after the label are not a label cell: the rule is their first divider.)
  const early = cell ? thingFrom(xs) : undefined
  const thing = early && (early.lead ?? early.box).x <= edge!.x1 + 0.01 ? early : undefined
  if (cell && !thing) xs = edge!.x1 + 0.003
  const stop = stopAt(page, line, xs - 0.004, skip)
  const found = thing ?? thingFrom(xs)
  if (found && free(found.box)) return { box: found.box, thing: found }

  // 2. The rule under the band.
  let xe = stop
  const side = sideAfter(page, line, xs + 0.01)
  if (side) xe = Math.min(xe, side.x0)
  // A run of dividers close together is a row of cells (not drawn as a comb): the space is the whole row.
  if (side && side.x0 < stop) {
    const mid = (line.y0 + line.y1) / 2
    const run = page.vs.filter((v) => v.x0 >= side.x0 && v.x0 < stop && v.y0 <= mid && v.y1 >= mid).sort((a, b) => a.x0 - b.x0)
    let last = run[0]
    let count = 1
    for (const v of run.slice(1)) {
      if (v.x0 - last.x1 > 0.09) break
      last = v
      count++
    }
    if (count >= 3) xe = Math.min(stop, last.x1)
  }
  if (xe - xs < NARROW) return undefined
  const { top, bot } = bandAt(page, lb, xs, xe)
  if (!bot) return undefined
  // A label at the top of a tall band has its space under it, not beside it.
  const tall = top ? bot.y0 - top.y1 > CAP : false
  if (tall && lb.y - top!.y1 <= 0.02) return undefined
  // A label hugging the rule above it is printed under that rule: it belongs to what is above it.
  if (top && !cell && lb.y - top.y1 < lb.h * 0.35) return undefined
  if (bot.y0 - lb.y > 0.1) return undefined
  const y1 = bot.y0 - 0.001
  const y0 = top && !tall ? top.y1 + 0.002 : Math.max(y1 - CAP, lb.y - 0.01)
  const end = bot.x1 < xe && bot.x1 > xs + 0.02 ? bot.x1 : xe
  const box = clip(boxOf({ x0: xs, x1: end, y0, y1 }), page, skip, lb)
  return box && free(box) ? { box } : undefined
}

/** A place for a label, with how far off it is (a page's height as 1): the nearest wins when two labels want one box. */
type Candidate = Place & { d: number }

/** Below the label: things drawn under it (the nearest first), and the band under it down to a rule. */
function below(page: Page, lb: Box, skip: Box[], taken: Set<Thing>): Candidate[] {
  const out: Candidate[] = []
  // The label runs on to the next line, which ends in leader dots and a box ("Income in respect of other
  // profits arising / from sources not included above ......… N [box]"): that box is its answer.
  for (const t of page.things) {
    if (taken.has(t) || !t.lead || t.lead.y < bottom(lb) - lb.h * 0.5 || t.lead.y - bottom(lb) > 0.03 || holdsWords(page, t.box, skip)) continue
    const lead = t.lead
    if (page.words.some((w) => Math.abs(w.box.x - lb.x) <= 0.02 && cover(w.box.y, bottom(w.box), lead.y - 0.004, bottom(lead) + 0.004) > 0 && right(w.box) <= lead.x + 0.01)) out.push({ box: t.box, thing: t, d: lead.y - bottom(lb) })
  }
  // A thing drawn under the label and lined up with it.
  for (const t of page.things) {
    if (taken.has(t) || t.box.y < bottom(lb) - lb.h * 0.5 || t.box.y - bottom(lb) > 0.07 || holdsWords(page, t.box, skip)) continue
    if (cover(t.box.x, right(t.box), lb.x, right(lb)) > 0 || Math.abs(t.box.x - lb.x) <= 0.04) out.push({ box: t.box, thing: t, d: Math.max(0, t.box.y - bottom(lb)) })
  }
  // The rule under it.
  const x0 = lb.x - 0.001
  const probe = { x0, x1: Math.min(0.97, x0 + 0.15) }
  const bot = page.hs.filter((e) => e.y0 >= bottom(lb) + 0.004 && e.y0 - bottom(lb) <= 0.14 && cover(e.x0, e.x1, probe.x0, probe.x1) >= 0.08).sort((a, b) => a.y0 - b.y0)[0]
  if (bot) {
    const { top } = bandAt(page, lb, x0, probe.x1)
    const nearTop = top ? lb.y - top.y1 <= 0.02 : false
    const y1 = bot.y0 - 0.001
    const y0 = nearTop ? bottom(lb) + 0.004 : Math.max(bottom(lb) + 0.003, y1 - CAP)
    let xe = Math.min(0.97, bot.x1)
    const side = page.vs.filter((v) => v.x0 > x0 + 0.04 && cover(v.y0, v.y1, y0, y1) > (y1 - y0) * 0.5).sort((a, b) => a.x0 - b.x0)[0]
    if (side) xe = Math.min(xe, side.x0)
    const box = clip(boxOf({ x0: Math.max(x0, bot.x0 < x0 ? x0 : bot.x0), x1: xe, y0, y1 }), page, skip, lb)
    // (A drawn box is a surer answer than the space over a rule: it is a little further.)
    if (box) out.push({ box, d: bot.y0 - bottom(lb) + 0.05 })
  }
  return out
}

/** Above the label (a label printed under its box, or under a rule it belongs to). */
function above(page: Page, lb: Box, skip: Box[], taken: Set<Thing>): Candidate[] {
  const out: Candidate[] = []
  for (const t of page.things) {
    if (taken.has(t) || bottom(t.box) > lb.y + lb.h * 0.3 || lb.y - bottom(t.box) > 0.04 || holdsWords(page, t.box, skip)) continue
    if (cover(t.box.x, right(t.box), lb.x, right(lb)) > Math.min(lb.w, t.box.w) * 0.3) out.push({ box: t.box, thing: t, d: Math.max(0, lb.y - bottom(t.box)) })
  }
  // (Only a label printed right under the rule: one with a gap above it is a label of its own row.)
  const rule = page.hs.filter((e) => e.y1 <= lb.y + 0.002 && lb.y - e.y1 <= lb.h * 0.5 && cover(e.x0, e.x1, lb.x, right(lb)) > lb.w * 0.5).sort((a, b) => b.y1 - a.y1)[0]
  // A box open at the top, drawn as a floor and two sides, with the label under it: the cell between the sides.
  if (rule) {
    const cx = lb.x + lb.w / 2
    const sides = page.vs.filter((v) => Math.abs(v.y1 - rule.y1) <= 0.006 && v.y1 - v.y0 >= 0.006 && v.y1 - v.y0 <= 0.08)
    const l = sides.filter((v) => v.x1 <= cx + 0.002).sort((a, b) => b.x1 - a.x1)[0]
    const r = sides.filter((v) => v.x0 >= cx - 0.002).sort((a, b) => a.x0 - b.x0)[0]
    if (l && r && r.x0 - l.x1 > NARROW && cover(rule.x0, rule.x1, l.x1, r.x0) >= (r.x0 - l.x1) * 0.8) {
      const box = boxOf({ x0: l.x1 + 0.001, x1: r.x0 - 0.001, y0: Math.max(l.y0, r.y0) + 0.001, y1: rule.y0 - 0.001 })
      out.push({ box, d: Math.max(0, lb.y - rule.y1) })
      return out
    }
  }
  if (rule) {
    const x0 = Math.max(rule.x0, lb.x - 0.001)
    const x1 = Math.min(rule.x1, stopAt(page, { y0: rule.y0 - CAP, y1: rule.y0 }, x0, skip))
    const box = clip(boxOf({ x0, x1: Math.max(x1, x0), y0: rule.y0 - CAP, y1: rule.y0 - 0.001 }), page, skip, lb)
    if (box && box.w >= NARROW) out.push({ box, d: lb.y - rule.y1 + 0.05 })
  }
  return out
}

/** Dots (or a line) just before the label ("……… (ACCOUNT NAME)"): the label names what is written on them. */
function beforeOf(page: Page, lb: Box, skip: Box[], free: (b: Box) => boolean, taken: Set<Thing>): Place | undefined {
  const near = page.things
    .filter((t) => !taken.has(t) && !holdsWords(page, t.box, skip))
    .map((t) => ({ t, r: reach(lb, t.lead ?? t.box, page.ratio) }))
    .filter((x) => x.r?.how === 'before')
    .sort((a, b) => a.r!.d - b.r!.d)[0]
  return near && free(near.t.box) ? { box: near.t.box, thing: near.t } : undefined
}

/** Nothing drawn at all: the empty gap right of the label, the height of a line of writing. */
function gap(page: Page, lb: Box, skip: Box[], free: (b: Box) => boolean): Place | undefined {
  const line = lineOf(lb)
  const xs = right(lb) + 0.005
  const stop = Math.min(stopAt(page, line, xs - 0.004, skip), sideAfter(page, line, xs)?.x0 ?? 1)
  if (stop - xs < GAP) return undefined
  const h = Math.min(CAP, lb.h * 1.8)
  const cy = lb.y + lb.h / 2
  const box = clip(boxOf({ x0: xs, x1: stop, y0: cy - h / 2, y1: cy + h / 2 }), page, skip, lb)
  return box && free(box) ? { box } : undefined
}

/** A box never covers the label it belongs to: it starts after it, or under it. */
function offLabel(b: Box, lb: Box): Box | undefined {
  if (!touch(b, lb)) return b
  const after = right(lb) + 0.005
  if (right(b) - after >= NARROW) return { ...b, x: r4(after), w: r4(right(b) - after) }
  const under = bottom(lb) + 0.002
  if (bottom(b) - under >= 0.012) return { ...b, y: r4(under), h: r4(bottom(b) - under) }
  return undefined
}

// ── A lone square beside its label ──

function lone(f: Found, label: Box, spots: Spot[], taken: Set<Spot>, ratio: number): boolean {
  let best: { s: Spot; d: number } | undefined
  for (const s of spots) {
    if (s.kind !== 'tick' || taken.has(s)) continue
    const d = squareBy(label, s.box, ratio)
    if (d !== undefined && (!best || d < best.d)) best = { s, d }
  }
  if (!best) return false
  taken.add(best.s)
  f.option_boxes = [{ option: f.options[0] ?? 'Yes', ...best.s.box }]
  f.box = union([label, best.s.box])
  return true
}

// ── Putting every box on its page ──

/**
 * Put every box the reading found in its place by its printed label. A page with no drawn rules or
 * words (a scan) is not touched: use `anchor` for it. A box whose label is not on its page gets no
 * place. Changes the boxes in place, as `anchor` does.
 */
export function anchorByLabel(found: Found[], pages: { layout?: Layout; ratio: number }[]): void {
  const done = new Set<Found>()
  const taken = new Set<Spot>()
  const placed = new Map<number, Page>()
  for (const [p, entry] of pages.entries()) {
    const layout = entry.layout
    if (!layout?.rules?.length || !layout.words.length) continue
    const page = pageOf(layout, entry.ratio)
    placed.set(p, page)
    const here = found.filter((f) => f.page === p + 1)
    const spaces: Box[] = []
    const takenThings = new Set<Thing>()
    const free = (b: Box) => !spaces.some((s) => shared(s, b) > 0.4)

    // 1. The label of each box. Twins take the printed ones in reading order.
    const asked = new Map<string, Found[]>()
    for (const f of here) asked.set(labelOf(f), [...(asked.get(labelOf(f)) ?? []), f])
    const entries: Found_[] = []
    for (const f of here) {
      let row: number | undefined
      let heading = false
      let hits: Hit[] = []
      // "Item 3" or "Qty 2": a column heading over ruled rows and a row number, if the heading is one.
      const n = numbered(f.printed_text || f.label)
      const head = n ? find(n.head, page.lines) : []
      if (n && head.length && gridOf(page, head[0].box)) {
        hits = head
        row = n.n
        heading = true
      } else {
        hits = f.printed_text ? find(f.printed_text, page.lines) : []
        if (!hits.length) hits = find(f.label, page.lines)
      }
      const twins = asked.get(labelOf(f)) ?? [f]
      entries.push({ f, hits: plainest(hits, twins.length).sort(inOrder), row, k: twins.indexOf(f), heading })
    }

    const labels = new Map<Found, Hit>()
    const cells = new Map<Found, Box>()
    const gridBoxes = new Set<Found>()
    for (const e of entries) {
      if (!e.hits.length) continue
      const headings = e.hits.flatMap((h) => {
        const g = gridOf(page, h.box)
        return g ? [{ hit: h, grid: g }] : []
      })
      const twins = asked.get(labelOf(e.f))!
      // A heading over ruled rows: this box is a cell of that column (row 3 for "Item 3", else the kth).
      // A heading takes its row's cell or no place at all, never the heading row itself.
      // (A lone label over rows is a heading only if nothing is drawn to write in on its own line: "Estate/street" has its comb.)
      const bare = (h: Hit) => !page.things.some((t) => t.box.x >= right(h.box) - 0.006 && reach(h.box, t.box, page.ratio)?.how === 'row')
      if (headings.length && (e.heading || twins.length > headings.length || (twins.length === 1 && headings.length === e.hits.length && bare(headings[0].hit)))) {
        const { hit, grid } = headings[0]
        const cell = grid.rows[(e.row ?? e.k + 1) - 1]
        labels.set(e.f, hit)
        gridBoxes.add(e.f)
        if (cell && !TICKED.has(e.f.kind)) cells.set(e.f, { ...cell, x: r4(cell.x + 0.0015), w: r4(cell.w - 0.002) })
        continue
      }
      // The kth box with this label takes the kth printed one; a box with no printed one left has none.
      // A label printed in several places with one box: the one nearest the reader's guess (only to choose which label).
      const near = (h: Hit) => (e.f.box ? Math.hypot(h.box.x + h.box.w / 2 - (e.f.box.x + e.f.box.w / 2), (h.box.y - e.f.box.y) * entry.ratio) : 0) + (h.whole ? 0 : 10)
      const hit = twins.length > 1 ? e.hits[e.k] : [...e.hits].sort((a, b) => near(a) - near(b))[0]
      if (hit && (twins.length === 1 || e.k < e.hits.length)) labels.set(e.f, hit)
    }

    // 2. The write spaces, in order: right of the label for every box, then below, above, then the bare gap.
    const left = here.filter((f) => labels.has(f) && !TICKED.has(f.kind) && !gridBoxes.has(f))
    const skipOf = (f: Found) => [...labels.values()].filter((h) => h === labels.get(f)).map((h) => h.box)
    const result = new Map<Found, Place>()
    for (const [f, cell] of cells) {
      const c = clip(cell, page, [])
      if (c) {
        result.set(f, { box: c })
        spaces.push(c)
      }
    }
    const around = (f: Found) => {
      const lb = labels.get(f)!.box
      return { lb, skip: skipOf(f) }
    }
    const pass = (find_: (page: Page, lb: Box, skip: Box[], free: (b: Box) => boolean, taken: Set<Thing>) => Place | undefined, first?: boolean) => {
      for (const f of left) {
        if (result.has(f)) continue
        const { lb, skip } = around(f)
        const place = first ? (() => { const i = insideBox(page, lb, takenThings); return i && free(i.box) ? i : find_(page, lb, skip, free, takenThings) })() : find_(page, lb, skip, free, takenThings)
        if (!place) continue
        const b = offLabel(place.box, lb)
        if (!b || b.w < NARROW) continue
        result.set(f, { ...place, box: b })
        spaces.push(b)
        if (place.thing) takenThings.add(place.thing)
      }
    }
    pass(rightOf, true)
    // Below or above: the nearest drawn box to each label first, so a label printed under its box (form 08) does not
    // take the box of the label under it.
    const near: { f: Found; c: Candidate }[] = []
    for (const f of left) {
      if (result.has(f)) continue
      const { lb, skip } = around(f)
      for (const c of [...below(page, lb, skip, takenThings), ...above(page, lb, skip, takenThings)]) near.push({ f, c })
    }
    for (const { f, c } of near.sort((a, b) => a.c.d - b.c.d)) {
      if (result.has(f)) continue
      const b = offLabel(c.box, labels.get(f)!.box)
      if (!b || b.w < NARROW || !free(b) || (c.thing && takenThings.has(c.thing))) continue
      result.set(f, { box: b, ...(c.thing ? { thing: c.thing } : {}) })
      spaces.push(b)
      if (c.thing) takenThings.add(c.thing)
    }
    pass((pg, lb, skip, fr, tk) => beforeOf(pg, lb, skip, fr, tk))
    pass((pg, lb, skip, fr) => gap(pg, lb, skip, fr))

    // 3. Write each one.
    for (const [f, place] of result) {
      const lb = labels.get(f)!.box
      const spot = place.thing?.spot
      if (spot && spot.kind !== 'box') {
        taken.add(spot)
        put(f, spot, lb, page.spots, taken, layout.words)
      } else f.box = place.box
      done.add(f)
    }
    // Ticks: each option's own square; a lone square beside its label.
    // (A question that is not printed ("Gender") still finds its squares by its options' words.)
    for (const f of here) {
      if (!TICKED.has(f.kind)) continue
      const hit = labels.get(f)
      if (ticks(f, hit?.box, page.lines, page.spots, taken, entry.ratio, 1.5) || (hit && (f.options.length <= 1 || f.kind === 'yes_no') && lone(f, hit.box, page.spots, taken, entry.ratio))) done.add(f)
    }
    // Spots now holding an answer are not free for `copies` (a detail asked for again further on).
    for (const s of page.spots) if (spaces.some((b) => shared(b, s.box) > 0.5)) taken.add(s)
  }
  // A detail asked for again further on ("I, ………  (ACCOUNT NAME)"), on the pages placed by label.
  copies(found, pages.map((pg, i) => (placed.has(i) ? { layout: { ...pg.layout!, spots: placed.get(i)!.spots } } : {})), taken)
  // Not found on its page: no place at all, never the reading's guess.
  for (const f of found) {
    if (done.has(f) || !placed.has(f.page - 1)) continue
    f.box = null
    f.option_boxes = []
  }
}

/**
 * Where boxes go: by label on every page that has drawn rules and words, and by `anchor` (the older
 * rule, from the page's pixels) on a page without them.
 */
export function anchorAll(found: Found[], pages: { layout?: Layout; ratio: number }[]): void {
  const byLabel = pages.map((p) => !!p.layout?.rules?.length && !!p.layout.words.length)
  if (byLabel.some(Boolean)) anchorByLabel(found, pages)
  if (byLabel.every(Boolean)) return
  anchor(found, pages.map((p, i) => (byLabel[i] ? { ratio: p.ratio } : p)))
}
