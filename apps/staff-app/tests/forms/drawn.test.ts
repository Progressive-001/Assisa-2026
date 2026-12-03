// What a typed PDF page draws and prints: its lines and boxes, letter-spaced words mended, and words
// that are hidden under a banner left out. Small made-up pages; no PDF is opened.
import { describe, expect, it } from 'vitest'
import { dropHidden, rulesFrom, shapesFrom, type DrawnShapes } from '../../src/features/forms/drawn'
import { find, layoutFrom, textLines, type Pixels, type Word } from '../../src/features/forms/layout'

const page = { w: 600, h: 800 }
const none: DrawnShapes = { rects: [], hlines: [], vlines: [] }
const word = (text: string, x: number, y: number, w = 0.05, h = 0.012): Word => ({ text, box: { x, y, w, h } })

describe('drawn rules', () => {
  it('pieces of a dashed line are one rule, and a far piece is another', () => {
    const hlines = [
      { x0: 50, x1: 100, y: 200 },
      { x0: 102, x1: 150, y: 200.3 },
      { x0: 152, x1: 200, y: 200 },
      { x0: 300, x1: 400, y: 200 },
    ]
    const rules = rulesFrom({ ...none, hlines }, page)
    expect(rules).toHaveLength(2)
    expect(rules[0].kind).toBe('h')
    expect(rules[0].box.x).toBeCloseTo(50 / 600, 3)
    expect(rules[0].box.w).toBeCloseTo(150 / 600, 3)
    expect(rules[0].box.y).toBeCloseTo(200 / 800, 2)
  })

  it('a line on another row stays its own rule', () => {
    const rules = rulesFrom({ ...none, hlines: [{ x0: 50, x1: 300, y: 200 }, { x0: 50, x1: 300, y: 230 }] }, page)
    expect(rules.map((r) => r.kind)).toEqual(['h', 'h'])
    expect(rules[1].box.y).toBeGreaterThan(rules[0].box.y)
  })

  it('a row of many short dividers is one strip, and long vertical rules stay', () => {
    const comb = Array.from({ length: 30 }, (_, i) => ({ x: 100 + i * 12, y0: 300, y1: 316 }))
    const rules = rulesFrom({ ...none, vlines: [...comb, { x: 80, y0: 400, y1: 600 }] }, page)
    expect(rules.filter((r) => r.kind === 'v')).toHaveLength(1)
    const strips = rules.filter((r) => r.kind === 'rect')
    expect(strips).toHaveLength(1)
    expect(strips[0].box.x).toBeCloseTo(100 / 600, 3)
    expect(strips[0].box.w).toBeCloseTo((29 * 12) / 600, 3)
  })

  it('a table row with a few dividers keeps each rule', () => {
    const cells = [300, 400, 500].map((x) => ({ x, y0: 300, y1: 330 }))
    expect(rulesFrom({ ...none, vlines: cells }, page).filter((r) => r.kind === 'v')).toHaveLength(3)
  })

  it('page-size fills and a box drawn twice are dropped or merged; a real box stays', () => {
    const fill = { x: 0, y: 0, w: 600, h: 800, filled: true, stroked: false, dark: false }
    const strip = { x: 0, y: 500, w: 600, h: 300, filled: true, stroked: false, dark: false }
    const box = { x: 100, y: 100, w: 200, h: 40, filled: false, stroked: true, dark: false }
    const rules = rulesFrom({ ...none, rects: [fill, strip, box, { ...box }] }, page)
    expect(rules).toHaveLength(1)
    expect(rules[0].kind).toBe('rect')
  })

  it('keeps no more than the cap of each kind, the longest first', () => {
    const vlines = Array.from({ length: 400 }, (_, i) => ({ x: 10 + i * 1.4, y0: 100 + (i % 7) * 100, y1: 130 + (i % 7) * 100 + (i === 399 ? 300 : 0) }))
    const rules = rulesFrom({ ...none, vlines }, page)
    expect(rules.length).toBeLessThanOrEqual(120)
    expect(rules.some((r) => r.box.h > 0.3)).toBe(true)
  })

  it('keeps the small tick squares when a page has more boxes than the cap, and drops the largest', () => {
    const squares = Array.from({ length: 120 }, (_, i) => ({ x: 20 + (i % 20) * 25, y: 20 + Math.floor(i / 20) * 40, w: 14, h: 14, filled: false, stroked: true, dark: false }))
    const big = Array.from({ length: 20 }, (_, i) => ({ x: 20, y: 300 + i * 20, w: 500 - i, h: 15, filled: false, stroked: true, dark: false }))
    const rules = rulesFrom({ ...none, rects: [...big, ...squares] }, page)
    expect(rules.filter((r) => r.kind === 'rect')).toHaveLength(100)
    expect(rules.filter((r) => r.kind === 'rect' && r.box.w < 0.05)).toHaveLength(100)
  })

  it('a solid dark bar is not a box', () => {
    const bar = { x: 50, y: 100, w: 400, h: 20, filled: true, stroked: false, dark: true }
    expect(rulesFrom({ ...none, rects: [bar] }, page)).toHaveLength(0)
  })

  it('layoutFrom keeps rules, checks them, and does not need them', () => {
    const base = { spots: [], words: [] }
    const kept = layoutFrom({ ...base, rules: [{ kind: 'h', box: { x: 0.1, y: 0.2, w: 0.5, h: 0.002 } }, { kind: 'x', box: { x: 0.1, y: 0.2, w: 0.5, h: 0.2 } }, { kind: 'v', box: { x: 2, y: 0.2, w: 0.5, h: 0.2 } }] })
    expect(kept?.rules).toEqual([{ kind: 'h', box: { x: 0.1, y: 0.2, w: 0.5, h: 0.002 } }])
    expect(layoutFrom(base)?.rules).toBeUndefined()
    const many = layoutFrom({ ...base, rules: Array.from({ length: 2000 }, () => ({ kind: 'rect', box: { x: 0.1, y: 0.1, w: 0.1, h: 0.1 } })) })
    expect(many!.rules!.length).toBeLessThanOrEqual(460)
  })
})

describe('reading the drawing commands', () => {
  // A tiny stand-in for pdf.js's OPS and operator list.
  const ops = { save: 10, restore: 11, transform: 12, constructPath: 13, stroke: 20, fill: 21, paintFormXObjectBegin: 30, paintFormXObjectEnd: 31, setFillRGBColor: 40, setFillGray: 41, closeStroke: 22, fillStroke: 23, eoFill: 24, eoFillStroke: 25, closeFillStroke: 26, closeEOFillStroke: 27 }
  const line = (x0: number, y0: number, x1: number, y1: number) => [0, x0, y0, 1, x1, y1]
  const toPage = (x: number, y: number) => [x, 800 - y]

  it('a line inside a form XObject is moved by its matrix', () => {
    const list = {
      fnArray: [ops.paintFormXObjectBegin, ops.constructPath, ops.paintFormXObjectEnd, ops.constructPath],
      argsArray: [[[1, 0, 0, 1, 100, 50], null], [ops.stroke, [line(0, 0, 200, 0)]], [], [ops.stroke, [line(0, 10, 200, 10)]]],
    }
    const { hlines } = shapesFrom(list, ops, toPage)
    expect(hlines).toHaveLength(2)
    expect(hlines[0]).toMatchObject({ x0: 100, x1: 300, y: 750 })
    expect(hlines[1]).toMatchObject({ x0: 0, x1: 200, y: 790 })
  })

  it('a paint with no path does not stop the page being read', () => {
    const list = { fnArray: [ops.constructPath, ops.constructPath], argsArray: [[ops.stroke, [null], null], [ops.stroke, [line(0, 0, 100, 0)]]] }
    expect(shapesFrom(list, ops, toPage).hlines).toHaveLength(1)
  })

  it('a circle is not a box, and a box drawn with straight curves is', () => {
    const k = 0.5523
    const circle = [0, 100, 50, 2, 100, 50 + 50 * k, 50 + 50 * k, 100, 50, 100, 2, 50 - 50 * k, 100, 0, 50 + 50 * k, 0, 50, 2, 0, 50 - 50 * k, 50 - 50 * k, 0, 50, 0, 2, 50 + 50 * k, 0, 100, 50 - 50 * k, 100, 50]
    const curve = (x0: number, y0: number, x1: number, y1: number) => [2, x0, y0, x1, y1, x1, y1]
    const box = [0, 0, 0, ...curve(40, 0, 40, 0), ...curve(40, 20, 40, 20), ...curve(0, 20, 0, 20), ...curve(0, 0, 0, 0)]
    const list = { fnArray: [ops.constructPath, ops.constructPath], argsArray: [[ops.stroke, [circle]], [ops.stroke, [box]]] }
    expect(shapesFrom(list, ops, toPage).rects).toHaveLength(1)
  })

  it('a transform before a line scales it, and restore undoes it', () => {
    const list = {
      fnArray: [ops.save, ops.transform, ops.constructPath, ops.restore, ops.constructPath],
      argsArray: [[], [2, 0, 0, 2, 0, 0], [ops.stroke, [line(10, 10, 60, 10)]], [], [ops.stroke, [line(10, 10, 60, 10)]]],
    }
    const { hlines } = shapesFrom(list, ops, toPage)
    expect(hlines.map((l) => [l.x0, l.x1])).toEqual([[20, 120], [10, 60]])
  })
})

describe('letter-spaced words are matched, not rewritten', () => {
  const lines = (list: Word[]) => textLines(list, 1.414)
  it('"CIT Y:", "QT Y" and "S U R N A M E" are found by their labels', () => {
    const list = [word('CIT Y:', 0.1, 0.1), word('QT Y', 0.1, 0.2), word('S U R N A M E', 0.1, 0.3)]
    expect(find('city', lines(list))).toHaveLength(1)
    expect(find('qty', lines(list))).toHaveLength(1)
    expect(find('surname', lines(list))).toHaveLength(1)
  })

  it('real words keep their own labels: "SEX M" is found as "Sex", "TAX N" as "Tax"', () => {
    const list = [word('SEX M', 0.1, 0.1), word('TAX N', 0.1, 0.2), word('BOX B', 0.1, 0.3), word('A B C D', 0.1, 0.4)]
    expect(find('sex', lines(list))).toHaveLength(1)
    expect(find('tax', lines(list))).toHaveLength(1)
    expect(find('box', lines(list))).toHaveLength(1)
  })
})

describe('words with no ink on the page', () => {
  const W = 400
  const H = 400
  const blank = () => ({ data: new Uint8ClampedArray(W * H * 4).fill(255), width: W, height: H }) as Pixels
  const ink = (img: Pixels, x0: number, y0: number, x1: number, y1: number) => {
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) img.data.fill(0, (y * W + x) * 4, (y * W + x) * 4 + 3)
  }

  it('drops a word that has nothing printed on the page, keeps one that has', () => {
    const img = blank()
    ink(img, 40, 40, 80, 48) // "NAME:" is drawn…
    const out = dropHidden([word('NAME:', 0.1, 0.1, 0.12, 0.04), word('SIGNATURE:', 0.1, 0.5, 0.2, 0.04)], img)
    expect(out.map((w) => w.text)).toEqual(['NAME:'])
  })

  it('keeps light grey words and words on a shaded band; drops words under a plain shape', () => {
    const img = blank()
    for (let y = 100; y < 130; y++) for (let x = 0; x < W; x++) img.data.fill(200, (y * W + x) * 4, (y * W + x) * 4 + 3)
    ink(img, 40, 108, 70, 120) // dark text on a grey band
    for (let y = 200; y < 230; y++) for (let x = 40; x < 100; x++) img.data.fill(150, (y * W + x) * 4, (y * W + x) * 4 + 3) // faint text on white
    const out = dropHidden([word('BAND', 0.08, 0.26, 0.15, 0.06), word('FAINT', 0.1, 0.5, 0.15, 0.08), word('HIDDEN', 0.5, 0.8, 0.2, 0.05)], img)
    expect(out.map((w) => w.text)).toEqual(['BAND', 'FAINT'])
  })

  it('drops a word that a different later word is printed over, but not a repeat of itself', () => {
    const img = blank()
    for (let x = 0; x < W; x += 4) ink(img, x, 0, x + 2, H) // printed all over
    const under = word('TOTAL:', 0.1, 0.1, 0.1, 0.03)
    const over = word('Hey there, this covers it all', 0.05, 0.1, 0.5, 0.03)
    expect(dropHidden([under, over], img).map((w) => w.text)).toEqual(['Hey there, this covers it all'])
    expect(dropHidden([under, { ...under }], img)).toHaveLength(2)
  })

  it('a big word printed later (a watermark) does not drop the small labels under it', () => {
    const img = blank()
    for (let x = 0; x < W; x += 4) ink(img, x, 0, x + 2, H)
    const label = word('NAME:', 0.1, 0.1, 0.1, 0.02)
    const watermark = word('DEMO VERSION', 0.0, 0.0, 1, 0.3)
    expect(dropHidden([label, watermark], img)).toHaveLength(2)
  })
})
