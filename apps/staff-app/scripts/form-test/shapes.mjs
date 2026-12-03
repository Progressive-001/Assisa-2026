// What a PDF page says about itself for free: the lines and rectangles it draws (from its operator
// list), the fillable fields it carries, and where each printed word is. Everything is in points from the
// page's top left corner. Only parsing: nothing in the file is run.

import { pdfjs, wordsOf } from './pdf.mjs'

const { OPS } = pdfjs
const STROKES = new Set([OPS.stroke, OPS.closeStroke, OPS.fillStroke, OPS.eoFillStroke, OPS.closeFillStroke, OPS.closeEOFillStroke])
const FILLS = new Set([OPS.fill, OPS.eoFill, OPS.fillStroke, OPS.eoFillStroke, OPS.closeFillStroke, OPS.closeEOFillStroke])
const THIN = 1.8

const times = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]]
const luma = (r, g, b) => (0.299 * r + 0.587 * g + 0.114 * b) / 255
const hex = (s) => (/^#[0-9a-f]{6}$/i.test(s) ? [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)) : undefined)

/** The paths of one drawing instruction, as lists of points (curves are marked and dropped later). */
function subpaths(data) {
  const out = []
  let cur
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

/** The page's drawn lines and rectangles, in points from the top left. */
export async function drawnShapes(page, viewport) {
  const list = await page.getOperatorList()
  const rects = []
  const hlines = []
  const vlines = []
  let ctm = [1, 0, 0, 1, 0, 0]
  let fill = 0
  const stack = []
  const toPage = (x, y) => {
    const u = [ctm[0] * x + ctm[2] * y + ctm[4], ctm[1] * x + ctm[3] * y + ctm[5]]
    return viewport.convertToViewportPoint(u[0], u[1])
  }
  for (let i = 0; i < list.fnArray.length; i++) {
    const fn = list.fnArray[i]
    const args = list.argsArray[i]
    if (fn === OPS.save) stack.push({ ctm, fill })
    else if (fn === OPS.restore) ({ ctm, fill } = stack.pop() ?? { ctm, fill })
    else if (fn === OPS.transform) ctm = times(ctm, args)
    else if (fn === OPS.setFillRGBColor) {
      const rgb = hex(args[0])
      if (rgb) fill = luma(...rgb)
    } else if (fn === OPS.setFillGray) fill = Number(args[0]) > 1 ? Number(args[0]) / 255 : Number(args[0])
    else if (fn === OPS.constructPath) {
      const paint = args[0]
      if (!STROKES.has(paint) && !FILLS.has(paint)) continue
      const data = (Array.isArray(args[1]) ? args[1] : [args[1]]).flatMap((a) => Array.from(a))
      for (const p of subpaths(data)) {
        // A box drawn with curves along its straight sides (many forms do): a box if every point sits on its edge.
        const pts = (p.curved ? p.all : p.points).map(([x, y]) => toPage(x, y))
        if (p.curved) {
          const cx = pts.map((c) => c[0])
          const cy = pts.map((c) => c[1])
          const [bx0, bx1, by0, by1] = [Math.min(...cx), Math.max(...cx), Math.min(...cy), Math.max(...cy)]
          if (bx1 - bx0 < THIN || by1 - by0 < THIN || !pts.every((c) => Math.abs(c[0] - bx0) < 0.6 || Math.abs(c[0] - bx1) < 0.6 || Math.abs(c[1] - by0) < 0.6 || Math.abs(c[1] - by1) < 0.6)) continue
          rects.push({ x: bx0, y: by0, w: bx1 - bx0, h: by1 - by0, filled: FILLS.has(paint), stroked: STROKES.has(paint), dark: FILLS.has(paint) && !STROKES.has(paint) && fill < 0.35 })
          continue
        }
        const segment = ([ax, ay], [bx, by]) => {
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
        else if (w >= THIN && h >= THIN) rects.push({ x: x0, y: y0, w, h, filled: FILLS.has(paint), stroked: STROKES.has(paint), dark: FILLS.has(paint) && !STROKES.has(paint) && fill < 0.35 })
      }
    }
  }
  return { rects, hlines, vlines }
}

/** All a page's shapes and words, in points (the input of draft.ts). */
export async function pageShapes(page) {
  const viewport = page.getViewport({ scale: 1 })
  const drawn = await drawnShapes(page, viewport)
  const text = await wordsOf(page, viewport)
  const pts = (b) => ({ x: b.x * viewport.width, y: b.y * viewport.height, w: b.w * viewport.width, h: b.h * viewport.height })
  return { ...drawn, runs: text.runs.map(pts), words: text.words.map((w) => ({ text: w.text, ...pts(w.box) })), size: { w: viewport.width, h: viewport.height } }
}

/** The fillable fields on a page, as boxes in points from the top left (exact: the file says where). */
export async function fieldsOf(page) {
  const viewport = page.getViewport({ scale: 1 })
  const out = []
  for (const a of await page.getAnnotations()) {
    if (a.subtype !== 'Widget' || a.hidden || !a.rect) continue
    const [x0, y0] = viewport.convertToViewportPoint(a.rect[0], a.rect[1])
    const [x1, y1] = viewport.convertToViewportPoint(a.rect[2], a.rect[3])
    const box = { x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.abs(x1 - x0), h: Math.abs(y1 - y0) }
    if (box.w < 2 || box.h < 2) continue
    out.push({
      box,
      type: a.fieldType,
      name: String(a.fieldName ?? ''),
      tip: String(a.alternativeText ?? ''),
      checkBox: Boolean(a.checkBox),
      radio: Boolean(a.radioButton),
      push: Boolean(a.pushButton),
      comb: Boolean(a.comb),
      multiLine: Boolean(a.multiLine),
      option: a.buttonValue ?? a.exportValue ?? '',
    })
  }
  return out
}
