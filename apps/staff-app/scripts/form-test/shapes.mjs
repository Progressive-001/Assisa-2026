// What a PDF page says about itself for free: the lines and rectangles it draws (from its operator
// list), the fillable fields it carries, and where each printed word is. Everything is in points from the
// page's top left corner. Only parsing: nothing in the file is run.

import { pdfjs, wordsOf } from './pdf.mjs'

const { OPS } = pdfjs

/** The page's drawn lines and rectangles, in points from the top left. The reading of the drawing
 *  commands is the app's own (`drawn.ts`, also used by the browser): pass that module as `drawn`. */
export async function drawnShapes(page, viewport, drawn) {
  // annotationMode 0: the page's own drawing only (fillable fields' widgets are not part of it).
  const list = await page.getOperatorList({ annotationMode: 0 })
  return drawn.shapesFrom(list, OPS, (x, y) => viewport.convertToViewportPoint(x, y))
}

/** All a page's shapes and words, in points (the input of draft.ts). */
export async function pageShapes(page, drawn) {
  const viewport = page.getViewport({ scale: 1 })
  const shapes = await drawnShapes(page, viewport, drawn)
  const text = await wordsOf(page, viewport)
  const pts = (b) => ({ x: b.x * viewport.width, y: b.y * viewport.height, w: b.w * viewport.width, h: b.h * viewport.height })
  return { ...shapes, runs: text.runs.map(pts), words: text.words.map((w) => ({ text: w.text, ...pts(w.box) })), size: { w: viewport.width, h: viewport.height } }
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
