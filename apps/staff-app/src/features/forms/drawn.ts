// What a typed PDF page draws and prints, read from the file rather than from pixels.
//
// 1. shapesFrom reads a page's drawing commands (pdf.js `getOperatorList`) and gives the straight
//    lines and rectangles it draws, in points from the page's top left. Form XObjects and the
//    transform matrix are applied, so a rule drawn inside a nested drawing is where it appears.
// 2. rulesFrom turns those into the layout's `rules`: dashed or broken pieces on one line become one
//    rule, a comb's many short dividers are one strip, page-size fills are left out, and there is a
//    cap on each kind, so a page full of dividers stays small.
// 3. dropHidden leaves out words with no ink on the drawn page (text covered by a banner).
// Pure functions: the browser (prepare.ts) and the form-test tools (scripts/form-test) use the same ones.

import type { Box } from '../../types.ts'
import type { Pixels, Rule, Word } from './layout.ts'

/** A drawn rectangle, in points. `dark` is a solid dark fill (a black bar). */
export type DrawnRect = { x: number; y: number; w: number; h: number; filled: boolean; stroked: boolean; dark: boolean }
export type DrawnShapes = { rects: DrawnRect[]; hlines: { x0: number; x1: number; y: number }[]; vlines: { x: number; y0: number; y1: number }[] }

/** What pdf.js gives for a page: parallel lists of operators and their arguments. */
export type OperatorList = { fnArray: ArrayLike<number>; argsArray: ArrayLike<unknown> }

/** The most operators read from a page: a page with more is cut here, so one page stays cheap. */
const MAX_OPERATORS = 400_000
/** A line thinner than this (in points) is a line; a rectangle thicker both ways is a box. */
const THIN = 1.8

type Matrix = number[]
const times = (m: Matrix, n: Matrix): Matrix => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]]
const luma = (r: number, g: number, b: number) => (0.299 * r + 0.587 * g + 0.114 * b) / 255
const hex = (s: unknown) => (typeof s === 'string' && /^#[0-9a-f]{6}$/i.test(s) ? [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)) : undefined)

type Subpath = { points: number[][]; all: number[][]; closed: boolean; curved: boolean }

/** The paths of one drawing instruction, as lists of points (a path with curves is marked). */
function subpaths(data: number[]): Subpath[] {
  const out: Subpath[] = []
  let cur: Subpath | undefined
  for (let i = 0; i < data.length; ) {
    const op = data[i++]
    if (op === 0) {
      cur = { points: [[data[i], data[i + 1]]], all: [[data[i], data[i + 1]]], closed: false, curved: false }
      out.push(cur)
      i += 2
    } else if (op === 1) {
      cur?.points.push([data[i], data[i + 1]])
      cur?.all.push([data[i], data[i + 1]])
      i += 2
    } else if (op === 2) {
      if (cur) {
        cur.curved = true
        for (let k = 0; k < 6; k += 2) cur.all.push([data[i + k], data[i + k + 1]])
      }
      i += 6
    } else if (op === 3) {
      if (cur) {
        cur.curved = true
        for (let k = 0; k < 4; k += 2) cur.all.push([data[i + k], data[i + k + 1]])
      }
      i += 4
    } else if (op === 4) {
      if (cur) cur.closed = true
    } else break
  }
  return out
}

/** The page's drawn lines and rectangles, in points from the top left. `ops` is pdf.js's `OPS`;
 *  `toPage` turns a point of the drawing into one on the page (the viewport's own conversion). */
export function shapesFrom(list: OperatorList, ops: Record<string, number>, toPage: (x: number, y: number) => number[]): DrawnShapes {
  const strokes = new Set([ops.stroke, ops.closeStroke, ops.fillStroke, ops.eoFillStroke, ops.closeFillStroke, ops.closeEOFillStroke])
  const fills = new Set([ops.fill, ops.eoFill, ops.fillStroke, ops.eoFillStroke, ops.closeFillStroke, ops.closeEOFillStroke])
  const rects: DrawnRect[] = []
  const hlines: DrawnShapes['hlines'] = []
  const vlines: DrawnShapes['vlines'] = []
  let ctm: Matrix = [1, 0, 0, 1, 0, 0]
  let fill = 0
  const stack: { ctm: Matrix; fill: number }[] = []
  const point = (x: number, y: number) => toPage(ctm[0] * x + ctm[2] * y + ctm[4], ctm[1] * x + ctm[3] * y + ctm[5])
  const total = Math.min(list.fnArray.length, MAX_OPERATORS)
  for (let i = 0; i < total; i++) {
    const fn = list.fnArray[i]
    const args = list.argsArray[i] as unknown[] | null
    // A form XObject is a drawing inside the page, with a matrix of its own: it works like save, transform … restore.
    if (fn === ops.save || fn === ops.paintFormXObjectBegin) {
      stack.push({ ctm, fill })
      if (fn === ops.paintFormXObjectBegin && Array.isArray(args) && Array.isArray(args[0]) && args[0].length === 6) ctm = times(ctm, args[0] as Matrix)
    } else if (fn === ops.restore || fn === ops.paintFormXObjectEnd) ({ ctm, fill } = stack.pop() ?? { ctm, fill })
    else if (fn === ops.transform && Array.isArray(args) && args.length === 6) ctm = times(ctm, args as Matrix)
    else if (fn === ops.setFillRGBColor && Array.isArray(args)) {
      const rgb = hex(args[0])
      if (rgb) fill = luma(rgb[0], rgb[1], rgb[2])
    } else if (fn === ops.setFillGray && Array.isArray(args)) fill = Number(args[0]) > 1 ? Number(args[0]) / 255 : Number(args[0])
    else if (fn === ops.constructPath && Array.isArray(args)) {
      const paint = args[0] as number
      if (!strokes.has(paint) && !fills.has(paint)) continue
      const data = (Array.isArray(args[1]) ? args[1] : [args[1]]).flatMap((a) => (a ? Array.from(a as ArrayLike<number>) : []))
      for (const p of subpaths(data)) {
        // A box drawn with curves along its straight sides (many forms do): a box if every point sits on its edge.
        const pts = (p.curved ? p.all : p.points).map(([x, y]) => point(x, y))
        const dark = fills.has(paint) && !strokes.has(paint) && fill < 0.35
        if (p.curved) {
          let [bx0, bx1, by0, by1] = [Infinity, -Infinity, Infinity, -Infinity]
          for (const c of pts) {
            bx0 = Math.min(bx0, c[0])
            bx1 = Math.max(bx1, c[0])
            by0 = Math.min(by0, c[1])
            by1 = Math.max(by1, c[1])
          }
          // A circle or an ellipse is not a box: it has no straight side and no point at a corner.
          const corner = (c: number[]) => (Math.abs(c[0] - bx0) < 0.6 || Math.abs(c[0] - bx1) < 0.6) && (Math.abs(c[1] - by0) < 0.6 || Math.abs(c[1] - by1) < 0.6)
          if (p.points.length < 3 && pts.filter(corner).length < 3) continue
          if (bx1 - bx0 < THIN || by1 - by0 < THIN || !pts.every((c) => Math.abs(c[0] - bx0) < 0.6 || Math.abs(c[0] - bx1) < 0.6 || Math.abs(c[1] - by0) < 0.6 || Math.abs(c[1] - by1) < 0.6)) continue
          rects.push({ x: bx0, y: by0, w: bx1 - bx0, h: by1 - by0, filled: fills.has(paint), stroked: strokes.has(paint), dark })
          continue
        }
        const segment = ([ax, ay]: number[], [bx, by]: number[]) => {
          if (Math.abs(ay - by) < 0.8 && Math.abs(ax - bx) > 3) hlines.push({ x0: Math.min(ax, bx), x1: Math.max(ax, bx), y: (ay + by) / 2 })
          else if (Math.abs(ax - bx) < 0.8 && Math.abs(ay - by) > 3) vlines.push({ x: (ax + bx) / 2, y0: Math.min(ay, by), y1: Math.max(ay, by) })
        }
        if (pts.length === 2) {
          segment(pts[0], pts[1])
          continue
        }
        // A rectangle: four corners (a fifth that returns to the first is fine), sides along the page.
        const corners = pts.length === 5 && Math.hypot(pts[4][0] - pts[0][0], pts[4][1] - pts[0][1]) < 0.5 ? pts.slice(0, 4) : pts
        if (corners.length !== 4) {
          // A line with a bend or an end tick ("OTHERS ______|"): each straight piece is a line.
          for (let k = 1; k < pts.length; k++) segment(pts[k - 1], pts[k])
          continue
        }
        const xs = corners.map((c) => c[0])
        const ys = corners.map((c) => c[1])
        const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
        if (!corners.every((c) => (Math.abs(c[0] - x0) < 0.6 || Math.abs(c[0] - x1) < 0.6) && (Math.abs(c[1] - y0) < 0.6 || Math.abs(c[1] - y1) < 0.6))) {
          for (let k = 1; k < pts.length; k++) segment(pts[k - 1], pts[k])
          continue
        }
        const w = x1 - x0
        const h = y1 - y0
        if (w < THIN && h > 3) vlines.push({ x: (x0 + x1) / 2, y0, y1 })
        else if (h < THIN && w > 3) hlines.push({ x0, x1, y: (y0 + y1) / 2 })
        else if (w >= THIN && h >= THIN) rects.push({ x: x0, y: y0, w, h, filled: fills.has(paint), stroked: strokes.has(paint), dark })
      }
    }
  }
  return { rects, hlines, vlines }
}

// ── Rules: the page's drawn lines, merged and capped ──

const r4 = (n: number) => Math.round(n * 10000) / 10000
/** Pieces of one line this close (in points) are one line: the gap between dashes. */
const JOIN_GAP = 4
/** Lines on the same row this close (in points) are on one line. */
const SAME_LINE = 1
/** A line shorter than this (in points) is a tick mark, not a rule. */
const MIN_RULE = 6
/** A run of at least this many equal short dividers is a row of letter cells: one strip. */
const COMB_PIECES = 8
const COMB_HEIGHT = 22
/** The most rules of each kind kept on a page (the longest). */
export const RULE_CAPS = { h: 200, v: 120, rect: 100 }
/** A box no longer than this (in points) either way is small: a tick square or a letter cell. */
const SMALL_BOX = 30
/** The thickness given to a line's box, as a fraction of the page. */
const THICK = 0.0015

/** Pieces on one line (`at` is where the line is; each piece runs from `a` to `b`), joined when they
 *  touch or leave a gap no wider than JOIN_GAP. */
function joined<T extends { a: number; b: number; at: number }>(pieces: T[]): { at: number; a: number; b: number; n: number }[] {
  const sorted = [...pieces].sort((p, q) => p.at - q.at)
  const lines: { at: number; a: number; b: number; n: number }[] = []
  let group: T[] = []
  const flush = () => {
    const mid = group.reduce((s, p) => s + p.at, 0) / group.length
    const along = [...group].sort((p, q) => p.a - q.a)
    let cur: { at: number; a: number; b: number; n: number } | undefined
    for (const p of along) {
      if (cur && p.a <= cur.b + JOIN_GAP) {
        cur.b = Math.max(cur.b, p.b)
        cur.n++
      } else {
        if (cur) lines.push(cur)
        cur = { at: mid, a: p.a, b: p.b, n: 1 }
      }
    }
    if (cur) lines.push(cur)
    group = []
  }
  for (const p of sorted) {
    if (group.length && p.at - group[0].at > SAME_LINE) flush()
    group.push(p)
  }
  if (group.length) flush()
  return lines
}

/** The longest `max` of a list, in their first order. */
const longest = <T>(list: T[], size: (t: T) => number, max: number) => {
  if (list.length <= max) return list
  const keep = new Set([...list].sort((p, q) => size(q) - size(p)).slice(0, max))
  return list.filter((t) => keep.has(t))
}

/** At most `max` boxes, in their first order: the small ones first (tick squares and letter cells are the
 *  hardest to find again), then the largest of the rest. */
function keepSmall(list: { x: number; y: number; w: number; h: number }[], max: number) {
  if (list.length <= max) return list
  const small = (r: { w: number; h: number }) => Math.max(r.w, r.h) <= SMALL_BOX
  const smalls = list.filter(small).sort((p, q) => q.w * q.h - p.w * p.h).slice(0, max)
  const rest = list.filter((r) => !small(r)).sort((p, q) => q.w * q.h - p.w * p.h).slice(0, max - smalls.length)
  const keep = new Set([...smalls, ...rest])
  return list.filter((r) => keep.has(r))
}

/** The page's drawn lines and boxes as layout rules, in fractions of the page. `page` is its size
 *  in the same unit as the shapes (points). */
export function rulesFrom(shapes: DrawnShapes, page: { w: number; h: number }): Rule[] {
  const { w: W, h: H } = page
  const rules: Rule[] = []
  const put = (kind: Rule['kind'], x: number, y: number, w: number, h: number) => {
    const bx = Math.min(Math.max(x / W, 0), 0.999)
    const by = Math.min(Math.max(y / H, 0), 0.999)
    rules.push({ kind, box: { x: r4(bx), y: r4(by), w: r4(Math.min(w / W, 1 - bx)), h: r4(Math.min(h / H, 1 - by)) } })
  }

  // Horizontal rules: pieces on one line join into one.
  const hs = joined(shapes.hlines.map((l) => ({ at: l.y, a: l.x0, b: l.x1 }))).filter((l) => l.b - l.a >= MIN_RULE)
  // Vertical rules: the same; then a run of many equal short dividers (a row of letter cells) is one strip.
  let vs = joined(shapes.vlines.map((l) => ({ at: l.x, a: l.y0, b: l.y1 }))).filter((l) => l.b - l.a >= MIN_RULE)
  const strips: { x0: number; x1: number; y0: number; y1: number }[] = []
  const rows = new Map<string, typeof vs>()
  for (const v of vs) {
    if (v.b - v.a > COMB_HEIGHT) continue
    const key = `${Math.round(v.a)}:${Math.round(v.b)}`
    rows.set(key, [...(rows.get(key) ?? []), v])
  }
  const combs = new Set<(typeof vs)[number]>()
  for (const row of rows.values()) {
    if (row.length < COMB_PIECES) continue
    const xs = row.map((v) => v.at)
    strips.push({ x0: Math.min(...xs), x1: Math.max(...xs), y0: row[0].a, y1: row[0].b })
    for (const v of row) combs.add(v)
  }
  vs = vs.filter((v) => !combs.has(v))

  // Boxes: the same box drawn twice is one; a page-size fill or background is not a box to write in.
  const seen = new Set<string>()
  const boxes = shapes.rects.filter((r) => {
    if (r.w * r.h >= W * H * 0.45) return false
    // A solid dark bar (a section title bar) is no box to write in.
    if (r.dark) return false
    if (r.filled && !r.stroked && r.w >= W * 0.9 && r.h >= H * 0.25) return false
    const key = [r.x, r.y, r.w, r.h].map((n) => Math.round(n * 2)).join(':')
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })

  for (const l of longest(hs, (l) => l.b - l.a, RULE_CAPS.h)) put('h', l.a, l.at - (THICK * H) / 2, l.b - l.a, THICK * H)
  for (const l of longest(vs, (l) => l.b - l.a, RULE_CAPS.v)) put('v', l.at - (THICK * W) / 2, l.a, THICK * W, l.b - l.a)
  const all = [...strips.map((s) => ({ x: s.x0, y: s.y0, w: s.x1 - s.x0, h: s.y1 - s.y0 })), ...boxes]
  for (const r of keepSmall(all, RULE_CAPS.rect)) put('rect', r.x, r.y, r.w, r.h)
  // Top to bottom, left to right: the order a person reads the page.
  return rules.sort((p, q) => p.box.y - q.box.y || p.box.x - q.box.x)
}

// ── Words: ones that are not on the page ──

/** Dark-on-light or light-on-dark, a word has ink: some of its box differs from the box's usual
 *  colour. A word with none is hidden (under a banner or a white shape). */
const INK_SHARE = 0.02
const INK_MIN = 6
const INK_LEVELS = 3

/** How many of a box's pixels are ink: far from the box's most common grey. */
export function inkIn(img: Pixels, box: Box): { ink: number; all: number } {
  const x0 = Math.max(0, Math.floor(box.x * img.width))
  const y0 = Math.max(0, Math.floor(box.y * img.height))
  const x1 = Math.min(img.width, Math.ceil((box.x + box.w) * img.width))
  const y1 = Math.min(img.height, Math.ceil((box.y + box.h) * img.height))
  const counts = new Array<number>(16).fill(0)
  const levels: number[] = []
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const p = (y * img.width + x) * 4
      const level = ((img.data[p] * 299 + img.data[p + 1] * 587 + img.data[p + 2] * 114) / 1000) >> 4
      levels.push(level)
      counts[level]++
    }
  }
  const background = counts.indexOf(Math.max(...counts))
  return { ink: levels.filter((l) => Math.abs(l - background) >= INK_LEVELS).length, all: levels.length }
}

const overlap = (a: Box, b: Box) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y))

/** The words that show on the drawn page, in their order. A word whose box has no ink is dropped (it
 *  is under a banner or a white shape); a box too small to judge stays. A word is also dropped when a
 *  different word later in the file is printed over most of it (the later one is on top: a banner's
 *  own text over the form's). */
export function dropHidden(list: Word[], img: Pixels): Word[] {
  const shown = list.filter((w) => {
    const { ink, all } = inkIn(img, w.box)
    return all < 12 || ink >= INK_MIN || ink >= all * INK_SHARE
  })
  // (Only a word of about the same size: a big word printed later is a watermark, and the labels under it stay.)
  const alike = (a: Box, b: Box) => a.h <= b.h * 2 && b.h <= a.h * 2
  return shown.filter((w, i) => !shown.some((o, j) => j > i && o.text !== w.text && alike(w.box, o.box) && overlap(w.box, o.box) >= Math.min(w.box.w * w.box.h, o.box.w * o.box.h) * 0.5))
}

/** A typed page's words as the layout keeps them: as printed, with hidden ones left out. */
export function tidyWords(list: Word[], img: Pixels): Word[] {
  return dropHidden(list, img)
}
