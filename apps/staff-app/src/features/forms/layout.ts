// Where to write on a form's page, found on the page itself rather than guessed.
//
// 1. findSpots looks at a page's pixels for every place made to be written in: a line (solid or
//    dotted), an empty box, a row of letter cells (a comb, one letter per cell, often in several
//    rows), and a tick square.
// 2. A PDF also says where each printed word is (wordsOf in prepare.ts reads them).
// 3. anchor puts each box the reading service found in its place: the label printed on the page is
//    found among the words, and the box goes in the empty spot that belongs to that label (beside it
//    on its line, or just below it); each option's tick goes in the square beside the option's words.
//    The service's own guess of where the box is only breaks a tie. A photo has no words: then the
//    guess is moved onto the spot it overlaps most.
// Pure functions, so the server can check and use what the browser found, and every rule is tested.

import type { Box } from '../../types.ts'

export type SpotKind = 'line' | 'box' | 'comb' | 'tick'
/** A place on the page made to be written in. A comb's cells are its letter cells, row by row. */
export type Spot = { kind: SpotKind; box: Box; cells?: Box[]; /** A line made of dots typed on the form ("Salary ………"): the way to a box at its end, not a place of its own. */ dots?: boolean }
/** A printed word (or a run of words), where it is on the page. */
export type Word = { text: string; box: Box }
/** A line or box the PDF itself draws (read from its drawing commands, not its pixels): a horizontal rule
 *  ('h', a thin box), a vertical rule ('v') or a rectangle. Dashed pieces are one rule. */
export type Rule = { kind: 'h' | 'v' | 'rect'; box: Box }
export type Layout = { spots: Spot[]; words: Word[]; /** Drawn rules and rectangles: only a typed PDF has them. */ rules?: Rule[] }

/** A page's pixels, as a canvas gives them (RGBA). */
export type Pixels = { data: Uint8ClampedArray; width: number; height: number }

const MAX_SPOTS = 500
const MAX_WORDS = 900
const MAX_RULES = 460
const MAX_CELLS = 80

const r4 = (n: number) => Math.round(n * 10000) / 10000

// ── Lines typed as dots ──

/** A run of dots or underscores typed as a line to write on ("DATE: …………", "………(ACCOUNT NAME)"),
 *  as a PDF's own text gives it. In the picture these are too faint and too spaced out to be found
 *  as a line, but the text says exactly where each one is. Several pieces on one row are one line. */
export function leaderSpots(runs: (Box & { dots?: boolean })[], spots: Spot[], img?: Pixels): Spot[] {
  const all = [...runs].filter((b) => b.w > 0 && b.h > 0).sort((a, b) => a.y + a.h - (b.y + b.h) || a.x - b.x)
  // A run that is a line of the picture (the box beside the dots, drawn as underscores) is that line,
  // not more of the dots before it: the dots stop where it starts, and are not joined to it.
  const sameRow = (a: Box, b: Box) => Math.abs(a.y + a.h - (b.y + b.h)) < Math.min(a.h, b.h) * 0.5
  const own = (b: Box) => spots.some((s) => s.kind === 'line' && Math.abs(s.box.x - b.x) <= 0.006 && Math.abs(s.box.w - b.w) <= b.w * 0.15 && s.box.y < b.y + b.h && s.box.y + s.box.h > b.y)
  const sorted = all.map((b) => {
    if (own(b)) return b
    const next = all.filter((o) => o !== b && own(o) && sameRow(o, b) && o.x > b.x + 0.02 && o.x < b.x + b.w).sort((p, q) => p.x - q.x)[0]
    return next ? { ...b, w: next.x - b.x } : b
  })
  const merged: (Box & { dots?: boolean })[] = []
  const ownRuns = new Set(all.filter(own))
  for (const [i, b] of sorted.entries()) {
    const last = ownRuns.has(all[i]) ? undefined : merged.find((m) => Math.abs(m.y + m.h - (b.y + b.h)) < Math.min(m.h, b.h) * 0.5 && b.x - (m.x + m.w) < Math.max(m.h, b.h) * 2 && b.x + b.w > m.x)
    if (!last) {
      merged.push({ ...b })
      continue
    }
    const x1 = Math.max(last.x + last.w, b.x + b.w)
    last.x = Math.min(last.x, b.x)
    last.w = x1 - last.x
    last.dots = last.dots !== false || b.dots !== false
  }
  const lines: Spot[] = merged
    // Underscores (`dots: false`) are a line to write on; only dots lead to a box at their end.
    .map((m) => ({ b: img ? onPage(m, img) : m, dots: m.dots !== false }))
    .filter(({ b }) => b.w >= 0.04)
    .map(({ b, dots }) => {
      // The dots sit on the line the text is printed on; the writing goes in a band above them.
      const floor = b.y + b.h
      const band = Math.min(0.025, Math.max(b.h * 1.6, 0.016))
      return { kind: 'line' as const, ...(dots ? { dots: true } : {}), box: { x: r4(b.x), y: r4(Math.max(0, floor - band)), w: r4(b.w), h: r4(Math.min(band, floor)) } }
    })
  // A dotted line also found in the picture is the same line: the text's one is exact.
  const same = (a: Box, b: Box) => {
    const dx = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)
    const dy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)
    return dx > Math.min(a.w, b.w) * 0.5 && dy > 0
  }
  const kept = spots.filter((s) => s.kind !== 'line' || !lines.some((l) => same(l.box, s.box)))
  return capSpots([...kept, ...lines])
}

/** At most MAX_SPOTS spots. On a page with more, rows of letter cells and tick squares are kept first
 *  (the answers that are hardest to find again), then boxes, then lines; each group in page order. */
export function capSpots(spots: Spot[]): Spot[] {
  if (spots.length <= MAX_SPOTS) return spots
  const rank = { comb: 0, tick: 0, box: 1, line: 2 }
  const keep = new Set(
    spots
      .map((s, i) => ({ s, i }))
      .sort((a, b) => rank[a.s.kind] - rank[b.s.kind] || a.i - b.i)
      .slice(0, MAX_SPOTS)
      .map((x) => x.s),
  )
  return spots.filter((s) => keep.has(s))
}

/** At most MAX_CELLS letter cells, kept in whole rows: a row is never cut in the middle (unless it is
 *  longer than the cap by itself), so a dense page keeps the rows it has. */
export function capCells(cells: Box[]): Box[] {
  if (cells.length <= MAX_CELLS) return cells
  const rows: Box[][] = []
  for (const c of cells) {
    const row = rows[rows.length - 1]
    if (row && Math.abs(c.y - row[0].y) < row[0].h * 0.5) row.push(c)
    else rows.push([c])
  }
  const out: Box[] = []
  for (const row of rows) {
    if (out.length + row.length > MAX_CELLS) {
      if (!out.length) out.push(...row.slice(0, MAX_CELLS))
      break
    }
    out.push(...row)
  }
  return out
}

/** Where a run of dots really starts and ends. The text gives one width for "DATE: ……", shared out
 *  here letter by letter, but dots are narrower than letters. On the page, letters reach up and dots
 *  don't: the dots start after the last tall mark before them, and end before the next one. */
function onPage(b: Box, img: Pixels): Box {
  const { width: W, height: H, data } = img
  const y0 = Math.max(0, Math.floor(b.y * H))
  const y1 = Math.min(H - 1, Math.ceil((b.y + b.h) * H))
  const mid = y0 + Math.round((y1 - y0) * 0.55)
  const inkAt = (x: number, y: number) => {
    const p = (y * W + x) * 4
    return 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2] < INK
  }
  const tall = (x: number) => {
    for (let y = y0; y <= mid; y++) if (inkAt(x, y)) return true
    return false
  }
  const low = (x: number) => {
    for (let y = mid + 1; y <= y1; y++) if (inkAt(x, y)) return true
    return false
  }
  const px = (v: number) => Math.min(W - 1, Math.max(0, Math.round(v * W)))
  const reach = px(0.04)
  let start = px(b.x)
  let end = px(b.x + b.w)
  // Start: past any letters around the guessed start, then at the first dot.
  for (let x = Math.max(0, start - reach); x <= Math.min(W - 1, start + reach); x++) if (tall(x)) start = x + 1
  while (start < end && !low(start)) start++
  // End: before the next word, then at the last dot.
  for (let x = start; x <= Math.min(W - 1, end + reach); x++) {
    if (tall(x)) {
      end = x - 1
      break
    }
    if (x > end) end = low(x) ? x : end
  }
  while (end > start && !low(end)) end--
  if (end - start < W * 0.02 || Math.abs(start / W - b.x) > 0.06 || Math.abs((end + 1) / W - (b.x + b.w)) > 0.06) return b
  return { ...b, x: start / W, w: (end + 1 - start) / W }
}

// ── Finding the spots ──

/** Darker than this is ink (lines, borders, print); lighter is paper (white, or a pale grey panel). */
const INK = 200
/** Light grey, for letter cells printed faintly (faintCells). Paper and pale panels stay lighter. */
const FAINT = 224

type Rect = { x0: number; y0: number; x1: number; y1: number }

/** Every place to write on the page: lines, boxes, letter cells and tick squares. */
export function findSpots(img: Pixels): Spot[] {
  const { width: W, height: H, data } = img
  const N = W * H
  const ink = new Uint8Array(N)
  for (let i = 0, p = 0; i < N; i++, p += 4) ink[i] = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2] < INK ? 1 : 0

  const rects = enclosed(ink, W, H)
  rects.push(...faintCells(data, W, H, rects))
  const spots: Spot[] = []
  const frac = (r: Rect): Box => ({ x: r4(r.x0 / W), y: r4(r.y0 / H), w: r4((r.x1 - r.x0 + 1) / W), h: r4((r.y1 - r.y0 + 1) / H) })

  // Small boxes side by side, the same height, sharing their walls: a row of letter cells.
  const small = (r: Rect) => r.x1 - r.x0 < W * 0.045 && r.y1 - r.y0 < H * 0.03
  const smalls = rects.filter(small).sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0)
  const big = rects.filter((r) => !small(r))
  const rows: Rect[][] = []
  const inRow = new Set<Rect>()
  for (const r of smalls) {
    if (inRow.has(r)) continue
    const row = [r]
    inRow.add(r)
    for (;;) {
      const last = row[row.length - 1]
      const w = last.x1 - last.x0
      const next = smalls.find((s) => !inRow.has(s) && Math.abs(s.y0 - last.y0) <= 4 && Math.abs(s.y1 - last.y1) <= 4 && s.x0 > last.x1 && s.x0 - last.x1 <= Math.max(5, w * 0.35))
      if (!next) break
      row.push(next)
      inRow.add(next)
    }
    rows.push(row)
  }
  // Every row of cells is its own place, even rows directly under each other ("First name", "Middle
  // name", "Surname"). An answer that runs over several rows is put together from them by anchor.
  for (const row of rows.filter((r) => r.length >= 2)) {
    const all = { x0: Math.min(...row.map((c) => c.x0)), y0: row[0].y0, x1: Math.max(...row.map((c) => c.x1)), y1: row[0].y1 }
    spots.push({ kind: 'comb', box: frac(all), cells: row.slice(0, MAX_CELLS).map(frac) })
  }
  // A small box on its own: a tick square (or, if long and flat, a short box to write in).
  for (const row of rows.filter((r) => r.length === 1)) {
    const r = row[0]
    const ratio = (r.x1 - r.x0 + 1) / (r.y1 - r.y0 + 1)
    spots.push({ kind: ratio <= 2.6 ? 'tick' : 'box', box: frac(r) })
  }
  for (const r of big) spots.push({ kind: 'box', box: frac(r) })

  for (const line of lines(ink, W, H, rects)) spots.push({ kind: 'line', box: frac(line) })
  return capSpots(spots)
}

/** Solid coloured tabs and bars, which may hold light words ("Account Name" in white on red): their
 *  places in pixels, so the words in them can be read with the colours turned around. */
export function findBlocks(img: Pixels): { x: number; y: number; w: number; h: number }[] {
  const { width: W, height: H, data } = img
  const N = W * H
  const ink = new Uint8Array(N)
  // Strong colour or near black (never the grey walls of boxes, which would join a tab to its cells).
  for (let i = 0, p = 0; i < N; i++, p += 4) {
    const [r, g, b] = [data[p], data[p + 1], data[p + 2]]
    const lum = 0.299 * r + 0.587 * g + 0.114 * b
    ink[i] = (Math.max(r, g, b) - Math.min(r, g, b) > 90 && lum < INK) || lum < 70 ? 1 : 0
  }
  // Only solid colour: thin walls and strokes (of cells, of letters) aren't part of a tab.
  const k = Math.max(6, Math.round(H * 0.004))
  const wide = new Uint8Array(N)
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; ) {
      if (!ink[y * W + x]) {
        x++
        continue
      }
      let end = x
      while (end + 1 < W && ink[y * W + end + 1]) end++
      if (end - x + 1 >= k) for (let i = x; i <= end; i++) wide[y * W + i] = 1
      x = end + 1
    }
  }
  for (let x = 0; x < W; x++) {
    for (let y = 0; y < H; ) {
      if (!ink[y * W + x]) {
        y++
        continue
      }
      let end = y
      while (end + 1 < H && ink[(end + 1) * W + x]) end++
      const tall = end - y + 1 >= k
      for (let j = y; j <= end; j++) ink[j * W + x] = tall && wide[j * W + x] ? 1 : 0
      y = end + 1
    }
  }
  const seen = new Uint8Array(N)
  const stack = new Int32Array(N)
  const out: { x: number; y: number; w: number; h: number }[] = []
  for (let start = 0; start < N; start++) {
    if (!ink[start] || seen[start]) continue
    const { x0, y0, x1, y1, count } = flood(ink, 1, start, W, H, seen, stack)
    const w = x1 - x0 + 1
    const h = y1 - y0 + 1
    // Mostly filled, with room for words (the words are the holes in it).
    if (w >= W * 0.04 && h >= H * 0.008 && h <= H * 0.06 && count / (w * h) >= 0.5 && count / (w * h) <= 0.97) out.push({ x: x0, y: y0, w, h })
  }
  return out.slice(0, 60)
}

/** Every pixel joined to `start` with the same value in `mask` (1: ink, 0: paper): its bounds, how
 *  many, and whether it touches the page's edge. */
function flood(mask: Uint8Array, want: 0 | 1, start: number, W: number, H: number, seen: Uint8Array, stack: Int32Array) {
  let top = 0
  const visit = (j: number) => {
    if (mask[j] === want && !seen[j]) {
      seen[j] = 1
      stack[top++] = j
    }
  }
  visit(start)
  let x0 = W, y0 = H, x1 = 0, y1 = 0, count = 0, edge = false
  while (top) {
    const i = stack[--top]
    const x = i % W
    const y = (i - x) / W
    count++
    if (x < x0) x0 = x
    if (x > x1) x1 = x
    if (y < y0) y0 = y
    if (y > y1) y1 = y
    if (x === 0 || y === 0 || x === W - 1 || y === H - 1) edge = true
    if (x > 0) visit(i - 1)
    if (x < W - 1) visit(i + 1)
    if (y > 0) visit(i - W)
    if (y < H - 1) visit(i + W)
  }
  return { x0, y0, x1, y1, count, edge }
}

/** Paper fully closed in by straight ink walls, and nearly empty: the inside of a box. */
function enclosed(ink: Uint8Array, W: number, H: number): Rect[] {
  const seen = new Uint8Array(W * H)
  const stack = new Int32Array(W * H)
  const out: Rect[] = []
  const minSide = Math.max(6, Math.round(W * 0.005))
  for (let start = 0; start < W * H; start++) {
    if (ink[start] || seen[start]) continue
    const { x0, y0, x1, y1, count, edge } = flood(ink, 0, start, W, H, seen, stack)
    const w = x1 - x0 + 1
    const h = y1 - y0 + 1
    if (edge || w < minSide || h < minSide || w > W * 0.95 || h > H * 0.2) continue
    // Nearly all paper inside (a label in a corner is fine), and walled in on all four sides.
    // A small one must be a true rectangle (the hole in an "o" or a "D" is rounded on a side).
    const tiny = w < W * 0.045 && h < H * 0.03
    if (count / (w * h) < (tiny ? 0.94 : w * h > W * H * 0.004 ? 0.9 : 0.8)) continue
    const r = { x0, y0, x1, y1 }
    if (walls(ink, W, H, r, tiny ? 2 : 3) < (tiny ? 0.96 : 0.88)) continue
    out.push(r)
  }
  return out
}

/** Letter cells printed in light grey, often with a grey hint in each ("D D M M Y Y Y Y"): too faint
 *  for the ink above, so looked for again with a lighter ink, a hint allowed inside. Kept only when in
 *  a row of such cells, and not where a box was already found. */
function faintCells(data: Uint8ClampedArray, W: number, H: number, found: Rect[]): Rect[] {
  const N = W * H
  const ink = new Uint8Array(N)
  for (let i = 0, p = 0; i < N; i++, p += 4) ink[i] = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2] < FAINT ? 1 : 0
  const seen = new Uint8Array(N)
  const stack = new Int32Array(N)
  const minSide = Math.max(6, Math.round(W * 0.005))
  const cells: Rect[] = []
  for (let start = 0; start < N; start++) {
    if (ink[start] || seen[start]) continue
    const { x0, y0, x1, y1, count, edge } = flood(ink, 0, start, W, H, seen, stack)
    const w = x1 - x0 + 1
    const h = y1 - y0 + 1
    if (edge || w < minSide || h < minSide || w >= W * 0.045 || h >= H * 0.03 || w / h > 2.6 || h / w > 2.6) continue
    if (count / (w * h) < 0.6) continue
    const r = { x0, y0, x1, y1 }
    if (walls(ink, W, H, r, 2) < 0.96) continue
    cells.push(r)
  }
  const over = (a: Rect, b: Rect) => a.x0 <= b.x1 && b.x0 <= a.x1 && a.y0 <= b.y1 && b.y0 <= a.y1
  const inside = (a: Rect, b: Rect) => a !== b && a.x0 >= b.x0 && a.x1 <= b.x1 && a.y0 >= b.y0 && a.y1 <= b.y1
  const kept = cells.filter((c) => !found.some((f) => over(c, f)) && !cells.some((o) => inside(c, o)))
  // A cell beside another the same size: part of a row (a lone one is more likely a letter's hole).
  const mate = (a: Rect, b: Rect) => a !== b && Math.abs(a.y0 - b.y0) <= 4 && Math.abs(a.y1 - b.y1) <= 4 && Math.abs(a.x1 - a.x0 - (b.x1 - b.x0)) <= 4 && Math.min(Math.abs(b.x0 - a.x1), Math.abs(a.x0 - b.x1)) <= Math.max(5, (a.x1 - a.x0) * 0.35)
  return kept.filter((c) => kept.some((o) => mate(c, o)))
}

/** How much of the box's outline is ink, just outside it (the weakest of its four sides). */
function walls(ink: Uint8Array, W: number, H: number, r: Rect, reach: number): number {
  const near = (x: number, y: number, dx: number, dy: number) => {
    for (let k = 1; k <= reach; k++) {
      const xx = x + dx * k
      const yy = y + dy * k
      if (xx >= 0 && yy >= 0 && xx < W && yy < H && ink[yy * W + xx]) return 1
    }
    return 0
  }
  let top = 0, bottom = 0, left = 0, right = 0
  for (let x = r.x0; x <= r.x1; x++) {
    top += near(x, r.y0, 0, -1)
    bottom += near(x, r.y1, 0, 1)
  }
  for (let y = r.y0; y <= r.y1; y++) {
    left += near(r.x0, y, -1, 0)
    right += near(r.x1, y, 1, 0)
  }
  const w = r.x1 - r.x0 + 1
  const h = r.y1 - r.y0 + 1
  return Math.min(top / w, bottom / w, left / h, right / h)
}

/** Lines to write on: thin, long, solid or dotted, with room above them (after any label). The space
 *  above the line, where the writing goes, is returned. */
function lines(ink: Uint8Array, W: number, H: number, rects: Rect[]): Rect[] {
  const minLen = Math.round(W * 0.05)
  const maxThick = Math.max(4, Math.round(H * 0.004))
  type Seg = { x0: number; x1: number; y0: number; y1: number; open: boolean }
  const segs: Seg[] = []
  let open: Seg[] = []
  const rowAt = (y: number) => ink.subarray(y * W, y * W + W)
  for (let y = 0; y < H; y++) {
    const row = rowAt(y)
    const runs: [number, number][] = []
    // Solid runs, and dotted ones (short marks close together).
    let x = 0
    while (x < W) {
      if (!row[x]) {
        x++
        continue
      }
      let end = x
      while (end + 1 < W && row[end + 1]) end++
      runs.push([x, end])
      x = end + 1
    }
    const long: [number, number][] = []
    for (let i = 0; i < runs.length; i++) {
      const [a, b] = runs[i]
      if (b - a + 1 >= minLen) {
        long.push([a, b])
        continue
      }
      if (b - a + 1 > 8) continue
      // A chain of dots.
      let j = i
      while (j + 1 < runs.length && runs[j + 1][1] - runs[j + 1][0] + 1 <= 8 && runs[j + 1][0] - runs[j][1] <= 12) j++
      const marks = j - i + 1
      if (marks >= 8 && runs[j][1] - a + 1 >= minLen && dotted(ink, W, H, y, a, runs[j][1])) {
        long.push([a, runs[j][1]])
        i = j
      }
    }
    const next: Seg[] = []
    for (const [a, b] of long) {
      const seg = open.find((s) => Math.min(s.x1, b) - Math.max(s.x0, a) >= 0.8 * Math.min(s.x1 - s.x0, b - a))
      if (seg) {
        seg.x0 = Math.min(seg.x0, a)
        seg.x1 = Math.max(seg.x1, b)
        seg.y1 = y
        next.push(seg)
      } else {
        const s = { x0: a, x1: b, y0: y, y1: y, open: true }
        segs.push(s)
        next.push(s)
      }
    }
    open = next
  }
  const out: Rect[] = []
  const thin = segs.filter((s) => s.y1 - s.y0 + 1 <= maxThick).sort((a, b) => a.y0 - b.y0)
  for (const s of thin) {
    // Not the wall of a box or of a row of cells.
    // (A row of cells counts as a whole: its top and bottom walls are long, each cell short.)
    const along = rects.filter((r) => Math.abs(s.y1 - (r.y0 - 1)) <= 5 || Math.abs(s.y0 - (r.y1 + 1)) <= 5).reduce((n, r) => n + Math.max(0, Math.min(s.x1, r.x1) - Math.max(s.x0, r.x0)), 0)
    const wall = along > 0.3 * (s.x1 - s.x0)
    if (wall) continue
    // The writing goes above the line: as tall as a line of handwriting, or up to the line above.
    const above = thin.filter((t) => t !== s && t.y1 < s.y0 && Math.min(t.x1, s.x1) - Math.max(t.x0, s.x0) > 0)
    const roof = Math.max(s.y0 - Math.round(H * 0.022), ...above.map((t) => t.y1 + 3))
    const floor = s.y0 - 2
    if (floor - roof < H * 0.008) continue
    // The top or bottom edge of a panel: walls go up or down from both its ends.
    if (post(ink, W, H, s.x0, s) && post(ink, W, H, s.x1, s)) continue
    // A bar standing on the line splits it: a place to write for each label.
    const cuts = bars(ink, W, H, s)
    const edges = [s.x0, ...cuts, s.x1]
    for (let k = 0; k + 1 < edges.length; k++) {
      const piece = { x0: k ? edges[k] + 4 : edges[k], x1: k + 2 < edges.length ? edges[k + 1] - 4 : edges[k + 1] }
      if (piece.x1 - piece.x0 >= minLen) {
        const spot = writingOn(ink, W, piece, roof, floor)
        if (spot) out.push(spot)
      }
    }
  }
  return out
}

/** The space to write in above a line: after a label at its start (from the first clear stretch).
 *  A bar at its end is fine; other writing above it means it isn't a line to write on. */
function writingOn(ink: Uint8Array, W: number, s: { x0: number; x1: number }, roof: number, floor: number): Rect | undefined {
  const ink_ = (x: number) => columnInk(ink, W, x, roof, floor)
  const clear = Math.round(W * 0.025)
  let start = -1
  for (let x = s.x0, run = 0; x <= s.x1; x++) {
    run = ink_(x) ? 0 : run + 1
    if (run >= clear) {
      start = x - run + 1
      break
    }
  }
  if (start < 0) return undefined
  let end = s.x1
  while (end > start && ink_(end) && s.x1 - end < W * 0.012) end--
  let inked = 0
  for (let x = start; x <= end; x++) inked += ink_(x) ? 1 : 0
  if (end - start < Math.max(W * 0.05, 0.3 * (s.x1 - s.x0)) || inked > (end - start) * 0.12) return undefined
  const x0 = start === s.x0 ? s.x0 : start + Math.round(W * 0.004)
  return { x0, y0: roof, x1: end, y1: floor }
}

/** A run of dots is a dotted line, not a row of letters: nothing just above or below it. */
function dotted(ink: Uint8Array, W: number, H: number, y: number, a: number, b: number): boolean {
  for (const dy of [-4, -5, 5, 6]) {
    const yy = y + dy
    if (yy < 0 || yy >= H) continue
    let n = 0
    for (let x = a; x <= b; x++) n += ink[yy * W + x]
    if (n > (b - a + 1) * 0.08) return false
  }
  return true
}

/** A wall joined to the end of a line, going up or down from it a good way, as at the corner of a
 *  panel (a short bar doesn't count, nor a wall nearby that doesn't touch the line). */
function post(ink: Uint8Array, W: number, H: number, end: number, s: { y0: number; y1: number }): boolean {
  // The ink joined to the line's end, within a small window around it.
  const rx = Math.round(W * 0.04)
  const ry = Math.round(H * 0.045)
  const x0 = Math.max(0, end - rx), x1 = Math.min(W - 1, end + rx)
  const y0 = Math.max(0, s.y0 - ry), y1 = Math.min(H - 1, s.y1 + ry)
  const seen = new Set<number>()
  const stack: number[] = []
  for (let y = s.y0; y <= s.y1; y++) if (ink[y * W + end]) stack.push(y * W + end)
  let top = s.y0, bottom = s.y1
  while (stack.length && seen.size < 40_000) {
    const i = stack.pop()!
    if (seen.has(i)) continue
    seen.add(i)
    const x = i % W
    const y = (i - x) / W
    if (y < top) top = y
    if (y > bottom) bottom = y
    for (const j of [i - 1, i + 1, i - W, i + W]) {
      const jx = j % W
      const jy = (j - jx) / W
      if (jx >= x0 && jx <= x1 && jy >= y0 && jy <= y1 && ink[j] && !seen.has(j)) stack.push(j)
    }
  }
  return bottom - s.y1 >= H * 0.03 || s.y0 - top >= H * 0.03
}

/** Where short upright bars stand on a line, splitting it between two labels ("Title | Surname"). */
function bars(ink: Uint8Array, W: number, H: number, s: { x0: number; x1: number; y0: number }): number[] {
  const k = Math.round(H * 0.008)
  const margin = Math.round(W * 0.02)
  const out: number[] = []
  if (s.y0 - k - 5 < 0) return out
  // Touching the line, or stopping just short of it.
  const standing = (x: number, gap: number) => {
    for (let y = s.y0 - gap - k; y < s.y0 - gap; y++) if (!ink[y * W + x]) return false
    return true
  }
  for (let x = s.x0 + margin; x <= s.x1 - margin; x++) {
    if ((standing(x, 0) || standing(x, 4)) && (!out.length || x - out[out.length - 1] > 6)) out.push(x)
  }
  return out
}

const columnInk = (ink: Uint8Array, W: number, x: number, y0: number, y1: number) => {
  for (let y = y0; y <= y1; y++) if (ink[y * W + x]) return true
  return false
}

// ── Checking what the browser sent ──

const plain = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** A box inside the page. */
export function boxIn(v: unknown): Box | undefined {
  if (!plain(v)) return undefined
  const n = (k: string) => (typeof v[k] === 'number' && Number.isFinite(v[k]) ? (v[k] as number) : NaN)
  const [x, y, w, h] = [n('x'), n('y'), n('w'), n('h')]
  if ([x, y, w, h].some(Number.isNaN) || x < 0 || y < 0 || x >= 1 || y >= 1 || w <= 0.001 || h <= 0.001) return undefined
  return { x: r4(x), y: r4(y), w: r4(Math.min(w, 1 - x)), h: r4(Math.min(h, 1 - y)) }
}

const KINDS: SpotKind[] = ['line', 'box', 'comb', 'tick']
const RULE_KINDS: Rule['kind'][] = ['h', 'v', 'rect']

/** A page's layout as sent by the browser, checked: at most so many spots and words, all inside the page. */
export function layoutFrom(v: unknown): Layout | undefined {
  if (!plain(v) || !Array.isArray(v.spots) || !Array.isArray(v.words)) return undefined
  const checked = v.spots.slice(0, MAX_SPOTS * 2).flatMap((s): Spot[] => {
    if (!plain(s) || !KINDS.includes(s.kind as SpotKind)) return []
    const box = boxIn(s.box)
    if (!box) return []
    const cells = s.kind === 'comb' && Array.isArray(s.cells) ? capCells(s.cells.slice(0, MAX_CELLS * 4).map(boxIn).filter((c): c is Box => !!c)) : undefined
    return [{ kind: s.kind as SpotKind, box, ...(cells?.length ? { cells } : {}), ...(s.kind === 'line' && s.dots === true ? { dots: true } : {}) }]
  })
  const spots = capSpots(checked)
  const words = v.words.slice(0, MAX_WORDS).flatMap((w): Word[] => {
    if (!plain(w) || typeof w.text !== 'string') return []
    const text = w.text.replace(/[\p{Cc}\p{Cf}]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 160)
    const box = boxIn(w.box)
    return text && box ? [{ text, box }] : []
  })
  const rules = Array.isArray(v.rules)
    ? v.rules.slice(0, MAX_RULES).flatMap((r): Rule[] => {
        const box = plain(r) ? boxIn(r.box) : undefined
        return plain(r) && box && RULE_KINDS.includes(r.kind as Rule['kind']) ? [{ kind: r.kind as Rule['kind'], box }] : []
      })
    : []
  return { spots, words, ...(rules.length ? { rules } : {}) }
}

// ── Putting each box in its place ──

/** What anchor needs from a box the reading service found (normalise's RawField has all of it). */
export type Found = {
  label: string
  printed_text: string
  kind: string
  options: string[]
  page: number
  box: Box | null
  option_boxes: (Box & { option: string })[]
  cells?: Box[]
  /** A space to write in beside an option ("Others (Specify) ______"). */
  write_ins?: (Box & { option: string })[]
  /** The same answer written again elsewhere (the customer's name on a later page). */
  copies?: { page: number; box: Box }[]
}

/** Words for matching: lower case, letters and digits only, single spaces. */
export const words = (s: string) =>
  s
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

export type TextLine = { text: string; parts: { from: number; to: number; box: Box }[] }

/** The page's words in lines, left to right (a wide gap starts a new run: another column). */
export function textLines(list: Word[], ratio: number): TextLine[] {
  const all = list.map((w) => ({ ...w, norm: words(w.text), mid: w.box.y + w.box.h / 2 })).filter((w) => w.norm).sort((a, b) => a.mid - b.mid)
  // Rows first (a word with a "g" or a "y" sits a little lower: still the same row)…
  const rows: (typeof all)[] = []
  for (const w of all) {
    const row = rows.find((r) => r.some((o) => Math.abs(o.mid - w.mid) < Math.min(o.box.h, w.box.h) * 0.5))
    if (row) row.push(w)
    else rows.push([w])
  }
  // …then each row left to right, split where a wide gap starts another column.
  const groups: (typeof all)[] = []
  for (const row of rows) {
    row.sort((a, b) => a.box.x - b.box.x)
    let g: typeof all = []
    for (const w of row) {
      const last = g[g.length - 1]
      if (last && w.box.x - (last.box.x + last.box.w) > Math.max(last.box.h, w.box.h) * ratio * 2.5) {
        groups.push(g)
        g = []
      }
      g.push(w)
    }
    if (g.length) groups.push(g)
  }
  return groups.map((g) => {
    let text = ''
    const parts: TextLine['parts'] = []
    for (const w of g.sort((a, b) => a.box.x - b.box.x)) {
      if (text) text += ' '
      parts.push({ from: text.length, to: text.length + w.norm.length, box: w.box })
      text += w.norm
    }
    return { text, parts }
  })
}

export const union = (list: Box[]): Box => {
  const x0 = Math.min(...list.map((b) => b.x))
  const y0 = Math.min(...list.map((b) => b.y))
  const x1 = Math.max(...list.map((b) => b.x + b.w))
  const y1 = Math.max(...list.map((b) => b.y + b.h))
  return { x: r4(x0), y: r4(y0), w: r4(x1 - x0), h: r4(y1 - y0) }
}

/** Where a label is printed. exact: it is one printed word or phrase; whole: nothing else is on its line. */
export type Hit = { box: Box; exact: boolean; whole: boolean; at: string; /** One letter off in a word ("AUTORISED"). */ close?: boolean }

/** The same word, or one letter off in a longer word: a misprint on the form ("AUTORISED") or a
 *  letter misread off the page. */
function sameWord(a: string, b: string): boolean {
  if (a === b) return true
  if (a.length < 5 || b.length < 5 || Math.abs(a.length - b.length) > 1) return false
  // One letter added, dropped or changed.
  let i = 0
  while (i < a.length && a[i] === b[i]) i++
  return a.slice(i + 1) === b.slice(i + 1) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i)
}

/** The whole label, each word the same or one letter off: where an exact search found nothing there. */
function closeHits(all: string[], lines: TextLine[], skip: Set<string>): Hit[] {
  const hits: Hit[] = []
  lines.forEach((line, li) => {
    const tokens: { w: string; from: number }[] = []
    for (const m of line.text.matchAll(/\S+/g)) tokens.push({ w: m[0], from: m.index })
    for (let t = 0; t + all.length <= tokens.length; t++) {
      const run = tokens.slice(t, t + all.length)
      if (!run.every((r, k) => sameWord(r.w, all[k])) || run.every((r, k) => r.w === all[k])) continue
      const from = run[0].from
      const end = run[run.length - 1].from + run[run.length - 1].w.length
      if (skip.has(`${li}:${from}`)) continue
      const covered = line.parts.filter((p) => p.to > from && p.from < end)
      hits.push({ box: union(covered.map((p) => p.box)), exact: false, whole: from === 0 && end === line.text.length, at: `${li}:${from}`, close: true })
    }
  })
  return hits
}

/** The label run together, where the page prints it spaced out ("CIT Y" for "CITY", "S U R N A M E"): the words side by
 *  side that, with their spaces taken out, are the label's letters, and one of them is a single letter. Real words
 *  ("SEX M", "TAX N") are never joined: the label has to be all of the run. */
function squashed(all: string[], lines: TextLine[]): Hit[] {
  const want = all.join('')
  if (want.length < 3) return []
  const hits: Hit[] = []
  lines.forEach((line, li) => {
    const tokens: { w: string; from: number; part: number }[] = []
    line.parts.forEach((p, part) => {
      for (const m of line.text.slice(p.from, p.to).matchAll(/\S+/g)) tokens.push({ w: m[0], from: p.from + m.index, part })
    })
    for (let t = 0; t < tokens.length; t++) {
      let run = ''
      for (let e = t; e < tokens.length && run.length < want.length; e++) {
        run += tokens[e].w
        if (run !== want) continue
        const piece = tokens.slice(t, e + 1)
        // Only a run with a single letter in it is a spaced-out word, and only one that is not the label's own plain words.
        if (piece.length < 2 || !piece.some((x) => x.w.length === 1) || piece.map((x) => x.w).join(' ') === all.join(' ')) break
        const covered = line.parts.filter((p) => p.to > piece[0].from && p.from < piece[piece.length - 1].from + piece[piece.length - 1].w.length)
        hits.push({ box: union(covered.map((p) => p.box)), exact: false, whole: t === 0 && e === tokens.length - 1, at: `${li}:${piece[0].from}`, close: true })
        break
      }
    }
  })
  return hits
}

/** Where these words are printed on the page: every place, as whole words. A long label that isn't
 *  found whole is looked for by its first words (it may run onto a second line). */
export function find(text: string, lines: TextLine[]): Hit[] {
  const all = words(text).split(' ').filter(Boolean)
  for (let n = all.length; n >= Math.min(2, all.length) && n > 0; n--) {
    const q = all.slice(0, n).join(' ')
    const hits: Hit[] = []
    lines.forEach((line, li) => {
      for (let i = line.text.indexOf(q); i >= 0; i = line.text.indexOf(q, i + 1)) {
        const end = i + q.length
        if ((i > 0 && line.text[i - 1] !== ' ') || (end < line.text.length && line.text[end] !== ' ')) continue
        const covered = line.parts.filter((p) => p.to > i && p.from < end)
        const exact = covered.length === 1 && covered[0].from === i && covered[0].to === end
        hits.push({ box: union(covered.map((p) => p.box)), exact, whole: i === 0 && end === line.text.length, at: `${li}:${i}` })
      }
    })
    // The whole label also where it is printed one letter off ("AUTORISED SIGNATORY" beside
    // "AUTHORISED SIGNATORY"): a second box with the same label takes it.
    if (n === all.length) hits.push(...closeHits(all, lines, new Set(hits.map((h) => h.at))))
    if (hits.length) return hits
  }
  return squashed(all, lines)
}

const centre = (b: Box) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 })

/** How far a spot is from a label, if it is where that label's answer goes (beside it on its line,
 *  just below it, or around it), and which of those it is; undefined if it isn't. Distances in page widths. */
export function reach(label: Box, spot: Box, ratio: number, far = false): { d: number; how: 'in' | 'row' | 'before' | 'below' } | undefined {
  const l = { x0: label.x, x1: label.x + label.w, y0: label.y * ratio, y1: (label.y + label.h) * ratio }
  const s = { x0: spot.x, x1: spot.x + spot.w, y0: spot.y * ratio, y1: (spot.y + spot.h) * ratio }
  const lh = l.y1 - l.y0
  // The label is printed inside the box.
  if (s.x0 <= l.x0 + 0.004 && s.x1 >= l.x1 - 0.004 && s.y0 <= l.y0 + lh * 0.6 && s.y1 >= l.y1 - lh * 0.6) return { d: 0.002, how: 'in' }
  const across = Math.min(l.y1, s.y1) - Math.max(l.y0, s.y0)
  // On the label's line, after it.
  if (across >= 0.3 * Math.min(lh, s.y1 - s.y0) && s.x0 >= l.x1 - lh) {
    const dx = Math.max(0, s.x0 - l.x1)
    return dx <= (far ? 0.8 : 0.45) ? { d: dx, how: 'row' } : undefined
  }
  // Just before the label on its line ("………… (ACCOUNT NAME)"): a little less likely.
  if (across >= 0.3 * Math.min(lh, s.y1 - s.y0) && s.x1 <= l.x0 + lh) {
    const dx = Math.max(0, l.x0 - s.x1)
    return dx <= 0.02 ? { d: dx + 0.01, how: 'before' } : undefined
  }
  // Below the label, under it or starting near it.
  if (s.y0 >= l.y0 + lh * 0.5) {
    const dy = Math.max(0, s.y0 - l.y1)
    const over = Math.min(l.x1, s.x1) - Math.max(l.x0, s.x0)
    const dx = over > 0 ? 0 : s.x0 > l.x1 ? s.x0 - l.x1 : l.x0 - s.x1
    if (dy > 0.09 || dx > 0.04) return undefined
    return { d: dy * 1.3 + dx * 2 + 0.004, how: 'below' }
  }
  return undefined
}

/** A currency mark printed between leader dots and their box. */
export const MARK = /^=?[N₦$]=?$/

/** The spots a label's answer may go in. A frame that holds other boxes (a panel round a section) is
 *  no place to write. A line of leader dots with a box at its end ("Salary ……… N [   ]") is the way
 *  to that box, not a place of its own: the box is where the answer goes, reached through its dots. */
export function placesOn(spots: Spot[], printed: Word[]): { places: Spot[]; leader: Map<Spot, Spot> } {
  const inside = (a: Box, b: Box) => a.x >= b.x - 0.004 && a.y >= b.y - 0.004 && a.x + a.w <= b.x + b.w + 0.004 && a.y + a.h <= b.y + b.h + 0.004
  const panel = (s: Spot) => s.kind === 'box' && spots.filter((o) => o !== s && o.kind !== 'line' && inside(o.box, s.box)).length >= 2
  const targets = spots.filter((s) => s.kind !== 'tick' && !panel(s))
  const leader = new Map<Spot, Spot>()
  const leaders = new Set<Spot>()
  for (const line of spots.filter((s) => s.kind === 'line' && s.dots)) {
    const end = line.box.x + line.box.w
    const to = targets
      .filter((b) => {
        // Not another line of dots, and not a tall box (a photo): the way to a line or a short box only.
        if (b === line || b.dots || b.box.h > line.box.h * 2) return false
        const across = Math.min(line.box.y + line.box.h, b.box.y + b.box.h) - Math.max(line.box.y, b.box.y)
        if (b.box.x - end < -0.01 || b.box.x - end > 0.05 || across < 0.3 * Math.min(line.box.h, b.box.h)) return false
        // Nothing printed between them but one currency mark (the "N" for naira): any other word is
        // another label, and the dots are not the way to a box beyond it.
        return !printed.some((w) => w.box.x + w.box.w > end && w.box.x < b.box.x && w.box.y < line.box.y + line.box.h && w.box.y + w.box.h > line.box.y && !MARK.test(w.text.trim()))
      })
      .sort((a, b) => a.box.x - b.box.x)[0]
    if (!to || leader.has(to)) continue
    leader.set(to, line)
    leaders.add(line)
  }
  return { places: spots.filter((s) => s.kind !== 'tick' && !panel(s) && !leaders.has(s)), leader }
}

/** A box the reading service found and the spot it overlaps most (for a page without words). */
export function overlap(a: Box, b: Box): number {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)
  if (w <= 0 || h <= 0) return 0
  return (w * h) / Math.min(a.w * a.h, b.w * b.h)
}

export const TICKED = new Set(['choice', 'multi_choice', 'yes_no'])

/**
 * Put every box the reading service found in its place on the page, using what is printed there:
 * each label's own spot, each option's own tick square. Changes the boxes in place (and sets a
 * comb's letter cells); a box that can't be matched keeps the service's guess.
 * `pages`: each page's layout (none for a page without one) and its height over its width.
 */
export function anchor(found: Found[], pages: { layout?: Layout; ratio: number }[]): void {
  const taken = new Set<Spot>()
  const labelsUsed = new Set<string>()
  const users = new Map<string, number>()
  // Each box put in a place found on its page; any other is never left at the reading's guess.
  const anchored = new Set<Found>()
  type Pair = { f: Found; spot: Spot; score: number; label?: Box }
  for (const [p, page] of pages.entries()) {
    const layout = page.layout
    if (!layout) continue
    const here = found.filter((f) => f.page === p + 1)
    const lines = textLines(layout.words, page.ratio)
    const { places, leader } = placesOn(layout.spots, layout.words)
    const pairs: Pair[] = []
    const labelOf = new Map<Found, Box>()
    // The same label printed more than once ("Please indicate account number" in three sections):
    // the boxes are listed in the order they are printed, so the first takes the first, and so on.
    const repeated = new Map<string, Found[]>()
    for (const f of here) {
      const k = words(f.printed_text || f.label)
      repeated.set(k, [...(repeated.get(k) ?? []), f])
    }
    for (const f of here) {
      // Where its label is printed: a label on its own line first, then the place nearest the
      // service's guess; never one another box has.
      // (Assisa's own name for the box only if its printed words aren't found.)
      const printed = f.printed_text ? find(f.printed_text, lines) : []
      const hits = printed.length ? printed : find(f.label, lines)
      const guess = f.box && centre(f.box)
      const near = (h: Hit) => (guess ? Math.hypot(centre(h.box).x - guess.x, (centre(h.box).y - guess.y) * page.ratio) : 0) + (h.whole ? 0 : 10) + (h.close ? 5 : 0)
      const free = hits.filter((h) => !labelsUsed.has(`${p}:${h.at}`))
      const twins = repeated.get(words(f.printed_text || f.label)) ?? []
      const inOrder = (a: Hit, b: Hit) => Math.floor(centre(a.box).x * 2) - Math.floor(centre(b.box).x * 2) || a.box.y - b.box.y
      // A label printed once for several boxes in a row ("Salary …… 2022 | 2023 | 2024"): each box
      // shares it, and takes the next place along the row.
      const sharing = hits.length > 0 && twins.length > hits.length
      const shared = sharing ? hits.sort((a, b) => near(a) - near(b))[0] : undefined
      const hit = twins.length > 1 && free.length >= twins.length - twins.indexOf(f) ? free.sort(inOrder)[0] : free.sort((a, b) => near(a) - near(b))[0] ?? shared
      const row = hit !== undefined && hit === shared
      // A box with no label of its own left (the third "Date" of two printed) takes only a place along
      // the label's own row, up to the next printed label: never one under it or further off.
      const reuse = row && free.length === 0
      const stop = hit && reuse ? Math.min(1, ...layout.words.filter((w) => w.box.x >= hit.box.x + hit.box.w - 0.002 && Math.abs(w.box.y + w.box.h / 2 - (hit.box.y + hit.box.h / 2)) < hit.box.h && !MARK.test(w.text.trim())).map((w) => w.box.x)) : 1
      // Which box this is among those using the same printed label (the first uses it first).
      const nth = hit ? (users.get(`${p}:${hit.at}`) ?? 0) : 0
      if (hit) {
        users.set(`${p}:${hit.at}`, nth + 1)
        labelsUsed.add(`${p}:${hit.at}`)
        labelOf.set(f, hit.box)
      }
      if (TICKED.has(f.kind)) continue
      const reached: { spot: Spot; d: number; how: string; tie: number; adjoins: boolean }[] = []
      for (const spot of places) {
        // The guess only breaks a tie: it is often far off, so it must never outweigh what is printed.
        // (Boxes sharing one label along a row go left to right in the order listed, not by their guesses.)
        const tie = guess && !sharing ? 0.05 * Math.hypot(centre(spot.box).x - guess.x, (centre(spot.box).y - guess.y) * page.ratio) : 0
        if (hit) {
          // A box at the end of leader dots is reached through them.
          const dots = leader.get(spot)
          const ways = [{ r: reach(hit.box, spot.box, page.ratio, row), at: spot.box }, ...(dots ? [{ r: reach(hit.box, dots.box, page.ratio, row), at: dots.box }] : [])]
          const best = ways.filter((w) => w.r !== undefined).sort((a, b) => a.r!.d - b.r!.d)[0]
          if (!best?.r || (reuse && (best.r.how !== 'row' || spot.box.x >= stop))) continue
          // Directly after the label: nothing printed between them but a currency mark.
          const adjoins = best.r.how === 'row' && best.at.x - (hit.box.x + hit.box.w) <= 0.06 && !layout.words.some((w) => w.box.x >= hit.box.x + hit.box.w - 0.002 && w.box.x + w.box.w <= best.at.x + 0.002 && Math.abs(w.box.y + w.box.h / 2 - (hit.box.y + hit.box.h / 2)) < hit.box.h && !MARK.test(w.text.trim()))
          reached.push({ spot, d: best.r.d, how: best.r.how, tie, adjoins })
        } else if (f.box) {
          const o = overlap(f.box, spot.box)
          if (o > 0.15) pairs.push({ f, spot, score: 1 + (1 - o) + tie })
        }
      }
      // A box after the label on its own line is the label's. One just below it belongs to the row
      // under it, and one just before it to the label on its left.
      // (A "before" box only loses to one that directly adjoins the label: "(ACCOUNT NAME) of ……" does not.)
      // A box sharing the label takes the place along the row that is its turn (the kth for the kth), or none.
      if (reuse) {
        const turn = reached.filter((r) => r.how === 'row').sort((a, b) => a.spot.box.x - b.spot.box.x)[nth]
        reached.splice(0, reached.length, ...(turn ? [turn] : []))
      }
      const onLine = reached.some((r) => r.how === 'row' && r.d <= 0.3)
      const next = reached.some((r) => r.how === 'row' && r.d <= 0.3 && r.adjoins)
      for (const r of reached) pairs.push({ f, spot: r.spot, score: r.d + r.tie + ((onLine && r.how === 'below') || (next && r.how === 'before') ? 0.1 : 0), label: hit?.box })
    }
    // The closest pairs first: each box gets one spot, each spot one box.
    const placed = new Set<Found>()
    for (const pair of pairs.sort((a, b) => a.score - b.score)) {
      if (placed.has(pair.f) || taken.has(pair.spot)) continue
      placed.add(pair.f)
      taken.add(pair.spot)
      put(pair.f, pair.spot, pair.label, layout.spots, taken, layout.words)
      anchored.add(pair.f)
    }
    // Tick boxes: each option's square, beside the option's words.
    for (const f of here.filter((f) => TICKED.has(f.kind))) if (ticks(f, labelOf.get(f), lines, layout.spots, taken, page.ratio)) anchored.add(f)
  }
  // Not found on its page: no place at all (staff put it on the page), never the reading's guess,
  // which is often far off.
  for (const f of found) {
    if (anchored.has(f) || !pages[f.page - 1]?.layout) continue
    f.box = null
    f.option_boxes = []
  }
  copies(found, pages, taken)
}

/** A detail asked for again further on, with no box of its own in the reading ("I, …………
 *  (ACCOUNT NAME)" at the end of the terms): a line nobody has, right beside a printed label that is
 *  exactly one box's own label, gets the same answer. Never a label two boxes share ("Date"). */
export function copies(found: Found[], pages: { layout?: Layout }[], taken: Set<Spot>) {
  const owners = new Map<string, Found[]>()
  for (const f of found) {
    const k = words(f.printed_text)
    // Only a name, written again on a later page ("(ACCOUNT NAME)" at the end of the terms): any other
    // detail repeated by its label (a "Date" on every page) is a different answer, not a copy.
    const aName = f.kind === 'name' || /\bname\b/i.test(f.label)
    if (k && f.box && aName && !TICKED.has(f.kind)) owners.set(k, [...(owners.get(k) ?? []), f])
  }
  for (const [p, page] of pages.entries()) {
    const layout = page.layout
    if (!layout) continue
    for (const spot of layout.spots) {
      if ((spot.kind !== 'line' && spot.kind !== 'box') || taken.has(spot)) continue
      const s = spot.box
      // Words on the same line as the space: those right after it, or right before it.
      const row = layout.words.filter((w) => w.box.y + w.box.h / 2 >= s.y && w.box.y + w.box.h / 2 <= s.y + s.h + w.box.h).sort((a, b) => a.box.x - b.box.x)
      const after: Word[] = []
      for (const w of row) {
        const end = after.length ? after[after.length - 1].box.x + after[after.length - 1].box.w : s.x + s.w
        if (w.box.x >= end - 0.01 && w.box.x - end <= (after.length ? 0.02 : 0.03)) after.push(w)
      }
      const before: Word[] = []
      for (const w of [...row].reverse()) {
        const start = before.length ? before[0].box.x : s.x
        if (w.box.x + w.box.w <= start + 0.01 && start - (w.box.x + w.box.w) <= (before.length ? 0.02 : 0.03)) before.unshift(w)
      }
      for (const label of [after, before]) {
        const mine = owners.get(words(label.map((w) => w.text).join(' ')))
        if (mine?.length !== 1 || mine[0].page >= p + 1) continue
        taken.add(spot)
        // Its label printed after it: the writing may start on the line above ("I, …… / …… (ACCOUNT NAME)").
        const start = label === after ? lineAbove(spot, layout.spots, taken) : undefined
        if (start) taken.add(start)
        mine[0].copies = [...(mine[0].copies ?? []), { page: p + 1, box: (start ?? spot).box }]
        break
      }
    }
  }
}

/** Write in the spot: the part of it after a label printed inside it; more of it for a long answer. */
/** A line whose label is printed after it ("……… (ACCOUNT NAME)") is often the second of two: the
 *  writing starts on the free line just above, lined up with it ("I, ………"). */
function lineAbove(spot: Spot, spots: Spot[], taken: Set<Spot>): Spot | undefined {
  if (spot.kind !== 'line') return undefined
  const s = spot.box
  return spots.find((o) => o.kind === 'line' && o !== spot && !taken.has(o) && o.box.y < s.y && s.y - (o.box.y + o.box.h) <= 0.02 && Math.abs(o.box.x - s.x) <= 0.02 && o.box.w >= s.w * 0.6)
}

export function put(f: Found, spot: Spot, label: Box | undefined, spots: Spot[], taken: Set<Spot>, printed: Word[] = []) {
  // Its label printed after it: start on the line above, when there is one lined up with it.
  if (label && spot.kind === 'line' && label.x >= spot.box.x + spot.box.w - 0.01) {
    const start = lineAbove(spot, spots, taken)
    if (start) {
      taken.add(start)
      f.box = start.box
      return
    }
  }
  let box = spot.box
  if (spot.kind === 'comb') {
    let cells = spot.cells ?? []
    let all = [spot.box]
    // A date in groups of cells (DD MM YYYY): the other groups on the same row too, after it and,
    // when "Date" is printed over the middle group, before it.
    if (f.kind === 'date') {
      const row = (s: Spot, b: Box) => s.kind === 'comb' && !taken.has(s) && Math.abs(s.box.y - b.y) < b.h * 0.4
      let last = spot.box
      while (cells.length < 8) {
        // (The nearest group each time, so the cells stay in reading order.)
        const next = spots.filter((s) => row(s, last) && s.box.x > last.x + last.w && s.box.x - (last.x + last.w) < 0.07).sort((a, b) => a.box.x - b.box.x)[0]
        if (!next) break
        taken.add(next)
        cells = cells.concat(next.cells ?? [])
        all.push(next.box)
        last = next.box
      }
      let first = spot.box
      while (cells.length < 8) {
        const before = spots.filter((s) => row(s, first) && s.box.x + s.box.w < first.x && first.x - (s.box.x + s.box.w) < 0.07 && cells.length + (s.cells?.length ?? 0) <= 8).sort((a, b) => b.box.x - a.box.x)[0]
        if (!before) break
        taken.add(before)
        cells = (before.cells ?? []).concat(cells)
        all.unshift(before.box)
        first = before.box
      }
    }
    // An address, a long answer or a name runs over the rows of cells straight under this one too
    // (lined up with it at the start, or at the end when this one starts further right, after its
    // label), but not a row with a label of its own (Address / City / State, one row each).
    // (A name only where the page has words to show the row below has no label of its own.)
    if (f.kind === 'address' || f.kind === 'longtext' || (f.kind === 'name' && printed.length > 0)) {
      let last = spot.box
      const labelled = (s: Spot) => printed.some((w) => w.box.x + w.box.w <= s.box.x + 0.005 && w.box.x > s.box.x - 0.45 && Math.abs(w.box.y + w.box.h / 2 - (s.box.y + s.box.h / 2)) < s.box.h * 0.6)
      for (let n = 0; n < 3; n++) {
        const gap = (s: Spot) => s.box.y - (last.y + last.h)
        const next = spots.find((s) => s.kind === 'comb' && !taken.has(s) && !labelled(s) && s !== spot && gap(s) >= -0.002 && gap(s) < Math.max(0.006, last.h * 0.6) && (Math.abs(s.box.x - last.x) < 0.01 || (Math.abs(s.box.x + s.box.w - (last.x + last.w)) < 0.01 && s.box.x < last.x)))
        if (!next) break
        taken.add(next)
        cells = cells.concat(next.cells ?? [])
        all.push(next.box)
        last = next.box
      }
    }
    f.cells = cells
    box = union(all)
  } else if (label && spot.kind === 'box' && label.x >= box.x && label.y >= box.y && label.x + label.w <= box.x + box.w + 0.004) {
    // The label is printed inside the box: write after it, or under it if there's no room beside it.
    const after = label.x + label.w + 0.006
    if (box.x + box.w - after >= box.w * 0.4) box = { ...box, x: r4(after), w: r4(box.x + box.w - after) }
    else if (box.y + box.h - (label.y + label.h) > label.h) box = { ...box, y: r4(label.y + label.h), h: r4(box.y + box.h - (label.y + label.h)) }
  } else if (spot.kind === 'line' && (f.kind === 'address' || f.kind === 'longtext')) {
    // An address or a long answer: the lines straight under this one too.
    let last = spot.box
    const all = [spot.box]
    for (let n = 0; n < 3; n++) {
      const next = spots.find((s) => s.kind === 'line' && !taken.has(s) && Math.abs(s.box.x - last.x) < 0.04 && s.box.y > last.y && s.box.y - (last.y + last.h) < 0.03)
      if (!next) break
      taken.add(next)
      all.push(next.box)
      last = next.box
    }
    box = union(all)
  }
  f.box = box
}

/** Each option's tick square: the one right beside the option's printed words. */
/** How far a tick square is from the words it belongs to: beside them (before or after), or just
 *  above them. Undefined when it isn't theirs. */
export function squareBy(t: Box, s: Box, ratio: number): number | undefined {
  const mid = s.y + s.h / 2
  const centre_ = s.x + s.w / 2
  const level = mid >= t.y - t.h * 0.6 && mid <= t.y + t.h * 1.6
  const before = t.x - (s.x + s.w)
  const after = s.x - (t.x + t.w)
  const up = (t.y - (s.y + s.h)) * ratio
  const over = centre_ >= t.x - 0.012 && centre_ <= t.x + t.w + 0.012 && up >= -0.004 && up <= 0.03
  if (level && before >= -0.004 && before <= 0.04) return Math.max(0, before)
  if (level && after >= -0.004 && after <= 0.035) return Math.max(0, after)
  return over ? Math.max(0, up) + 0.01 : undefined
}

export function ticks(f: Found, label: Box | undefined, lines: TextLine[], spots: Spot[], taken: Set<Spot>, ratio: number, far = 0.7): boolean {
  const options = f.options.length ? f.options : f.kind === 'yes_no' ? ['Yes', 'No'] : []
  type Pair = { option: string; spot: Spot; score: number }
  const pairs: Pair[] = []
  const guesses = new Map(f.option_boxes.map((b) => [words(b.option), b]))
  const near = new Map<string, Box[]>()
  for (const option of options) {
    const clean = option.replace(/^[\s☐☑☒□■▢◻⬜○●•*·\-–[\]()]+/u, '').trim()
    const guess = guesses.get(words(option)) ?? guesses.get(words(clean))
    const from = label ?? guess ?? f.box
    // The option's words: printed as their own, and nearest the label (or the service's guess).
    const hits = find(clean, lines).map((h) => {
      const c = centre(h.box)
      const o = from && centre(from)
      const d = o ? Math.hypot(c.x - o.x, (c.y - o.y) * ratio) : 0
      return { ...h, d: d + (h.exact || h.whole ? 0 : 0.05) }
    })
    near.set(option, hits.filter((h) => h.d < far).map((h) => h.box))
    for (const hit of hits.filter((h) => h.d < far)) {
      for (const spot of spots) {
        if (spot.kind !== 'tick' || taken.has(spot)) continue
        const gap = squareBy(hit.box, spot.box, ratio)
        if (gap !== undefined) pairs.push({ option, spot, score: gap + hit.d * 0.05 + (hit.exact || hit.whole ? 0 : 0.03) })
      }
    }
    // A page without words: the service's guess, on the square it overlaps most.
    if (!lines.length && guess) {
      for (const spot of spots) if (spot.kind === 'tick' && !taken.has(spot) && overlap(guess, spot.box) > 0.1) pairs.push({ option, spot, score: 1 - overlap(guess, spot.box) })
    }
  }
  // A yes or no question asked by one square on its own ("US Dollar Domiciliary Account ☐"): a tick
  // there is a yes, and no tick a no.
  if (f.kind === 'yes_no' && label && !pairs.some((p) => p.option === 'Yes')) {
    for (const spot of spots) {
      if (spot.kind !== 'tick' || taken.has(spot)) continue
      const gap = squareBy(label, spot.box, ratio)
      if (gap !== undefined) pairs.push({ option: 'Yes', spot, score: gap })
    }
  }
  const done = new Set<string>()
  const out: (Box & { option: string })[] = []
  for (const pair of pairs.sort((a, b) => a.score - b.score)) {
    if (done.has(pair.option) || taken.has(pair.spot)) continue
    done.add(pair.option)
    taken.add(pair.spot)
    out.push({ option: pair.option, ...pair.spot.box })
  }
  // An option with no square but a space to write in after its words ("Others (Specify) ______"):
  // what is specified is written there.
  const writeIns: (Box & { option: string })[] = []
  for (const option of options) {
    if (done.has(option)) continue
    let best: { spot: Spot; gap: number } | undefined
    for (const t of near.get(option) ?? []) {
      for (const spot of spots) {
        if ((spot.kind !== 'box' && spot.kind !== 'line') || taken.has(spot)) continue
        const s = spot.box
        const level = Math.abs(s.y + s.h / 2 - (t.y + t.h / 2)) < Math.max(s.h, t.h)
        const gap = s.x - (t.x + t.w)
        if (level && gap >= -0.005 && gap <= 0.12 && (!best || gap < best.gap)) best = { spot, gap }
      }
    }
    if (!best) continue
    taken.add(best.spot)
    writeIns.push({ option, ...best.spot.box })
  }
  if (writeIns.length) f.write_ins = writeIns
  if (!out.length && !writeIns.length) return false
  // An option without a square of its own gets no tick: a guess there ticks the wrong place.
  f.option_boxes = out
  const all = [...out, ...writeIns]
  f.box = union(label ? [label, ...all] : all)
  return true
}
