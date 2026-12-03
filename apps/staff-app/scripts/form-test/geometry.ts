// Boxes on a page, as fractions of the page (0 to 1) from its top left corner: x and y of the top
// left corner, w and h the width and height. The same unit the form reader and the answer keys use.

export type Box = { x: number; y: number; w: number; h: number }

export const area = (b: Box) => Math.max(0, b.w) * Math.max(0, b.h)

/** The area two boxes share. */
export function overlap(a: Box, b: Box): number {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)
  return w > 1e-9 && h > 1e-9 ? w * h : 0
}

/** Intersection over union: 1 for the same box, 0 for boxes that do not touch. */
export function iou(a: Box, b: Box): number {
  const shared = overlap(a, b)
  const union = area(a) + area(b) - shared
  return union > 0 ? shared / union : 0
}

export const centre = (b: Box) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 })

/** Whether a point is inside the box. */
export const holds = (b: Box, p: { x: number; y: number }) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h

/** The box rounded to 4 places, kept inside the page. */
export function tidy(b: Box): Box {
  const r = (n: number) => Math.round(n * 10000) / 10000
  const x = Math.min(Math.max(b.x, 0), 1)
  const y = Math.min(Math.max(b.y, 0), 1)
  return { x: r(x), y: r(y), w: r(Math.min(b.w, 1 - x)), h: r(Math.min(b.h, 1 - y)) }
}
