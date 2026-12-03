// Opening and drawing a PDF here in Node, the way the browser does it (src/features/forms/prepare.ts):
// pdf.js and @napi-rs/canvas (pdf.js's own optional canvas, already installed: no new dependency).
// Only parsing and drawing: nothing in a test form is ever run.

import { readFileSync } from 'node:fs'
import { createCanvas } from '@napi-rs/canvas'
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs'

export { pdfjs }

/** The prepare.ts numbers, kept the same. */
export const LONG_EDGE = 2400
export const KEPT_EDGE = 2000

export async function openPdf(path) {
  const task = pdfjs.getDocument({ data: new Uint8Array(readFileSync(path)), verbosity: 0, useSystemFonts: true, isEvalSupported: false })
  return { task, doc: await task.promise }
}

/** The page drawn on white, 3 times its size but at most LONG_EDGE tall (canvasFor + pdfPages in prepare.ts). */
export async function drawPage(page) {
  const base = page.getViewport({ scale: 1 })
  const scale = Math.min(1, LONG_EDGE / Math.max(base.width * 3, base.height * 3))
  const viewport = page.getViewport({ scale: 3 * scale })
  const canvas = createCanvas(Math.round(viewport.width), Math.round(viewport.height))
  const g = canvas.getContext('2d')
  g.fillStyle = '#fff'
  g.fillRect(0, 0, canvas.width, canvas.height)
  await page.render({ canvas, canvasContext: g, viewport, background: '#ffffff' }).promise
  return { canvas, viewport, base }
}

/** A page's pixels as the layout code wants them. */
export function pixelsOf(canvas) {
  const img = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height)
  return { data: img.data, width: canvas.width, height: canvas.height }
}

/** Where each printed word of a PDF page is, as fractions of the page, and the runs of dots or
 *  underscores typed as lines. A port of wordsOf in prepare.ts (the browser measures letters on a
 *  canvas; so does this). */
export async function wordsOf(page, viewport) {
  const content = await page.getTextContent()
  const words = []
  const runs = []
  const ruler = createCanvas(4, 4).getContext('2d')
  for (const item of content.items) {
    if (!('str' in item) || !item.str.trim()) continue
    const [, , c, d, e, f] = item.transform
    const tall = item.height || Math.hypot(c, d)
    const [x0, y0] = viewport.convertToViewportPoint(e, f)
    const [x1, y1] = viewport.convertToViewportPoint(e + item.width, f + tall)
    const x = Math.min(x0, x1) / viewport.width
    const y = Math.min(y0, y1) / viewport.height
    const w = Math.abs(x1 - x0) / viewport.width
    const h = Math.abs(y1 - y0) / viewport.height
    if (!(x >= 0 && y >= 0 && x < 1 && y < 1 && w > 0 && h > 0)) continue
    const str = item.str
    ruler.font = `100px ${content.styles[item.fontName]?.fontFamily ?? 'sans-serif'}`
    const whole = ruler.measureText(str).width || 1
    const at = (i) => (i <= 0 ? 0 : i >= str.length ? 1 : ruler.measureText(str.slice(0, i)).width / whole)
    for (const m of str.matchAll(/[.…_](?:[.…_\s]*[.…_])?/g)) {
      if (m[0].replace(/\s/g, '').replace(/…/g, '...').length < 2) continue
      const from = at(m.index)
      const to = at(m.index + m[0].length)
      runs.push({ x: x + w * from, y, w: w * (to - from), h, dots: /[.…]/.test(m[0]) })
    }
    for (const m of str.matchAll(/[^.…_]+|[.…_]{1,2}/g)) {
      const text = m[0].trim()
      if (!text || !/[\p{L}\p{N}]/u.test(text)) continue
      const from = at(m.index)
      const to = at(m.index + m[0].length)
      words.push({ text: text.slice(0, 160), box: { x: x + w * from, y, w: w * (to - from), h } })
    }
  }
  return { words: words.slice(0, 900), runs }
}

/** A canvas as a JPEG at a quality from 0 to 1. */
export const jpeg = (canvas, quality) => canvas.toBuffer('image/jpeg', Math.round(quality * 100))

/** The page as the browser keeps and sends it (pageOf in prepare.ts): at most KEPT_EDGE on its long
 *  side, JPEG at 0.8, then 0.72, then 0.64, and smaller by a fifth until it fits `maxBytes`. */
export function keptPage(canvas, maxBytes) {
  if (Math.max(canvas.width, canvas.height) > KEPT_EDGE) {
    const scale = KEPT_EDGE / Math.max(canvas.width, canvas.height)
    const kept = createCanvas(Math.round(canvas.width * scale), Math.round(canvas.height * scale))
    const g = kept.getContext('2d')
    g.imageSmoothingQuality = 'high'
    g.drawImage(canvas, 0, 0, kept.width, kept.height)
    canvas = kept
  }
  for (let tries = 0; tries < 4; tries++) {
    for (const quality of [0.8, 0.72, 0.64]) {
      const data = jpeg(canvas, quality)
      if (data.length <= maxBytes) return { data, w: canvas.width, h: canvas.height }
    }
    const smaller = createCanvas(Math.round(canvas.width * 0.8), Math.round(canvas.height * 0.8))
    smaller.getContext('2d').drawImage(canvas, 0, 0, smaller.width, smaller.height)
    canvas = smaller
  }
  return undefined
}
