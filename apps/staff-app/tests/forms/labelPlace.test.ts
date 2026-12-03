// Label-first placement on small made-up pages: the label is found among the words, and the box goes in
// what is drawn beside, under or over it (never on it, never over another printed word).
import { describe, expect, it } from 'vitest'
import { anchorAll, anchorByLabel } from '../../src/features/forms/labelPlace'
import type { Found, Layout, Rule, Spot, Word } from '../../src/features/forms/layout'
import type { Box } from '../../src/types'

const RATIO = 1.414
const word = (text: string, x: number, y: number, w = 0.06, h = 0.012): Word => ({ text, box: { x, y, w, h } })
const h = (x: number, y: number, w: number): Rule => ({ kind: 'h', box: { x, y, w, h: 0.002 } })
const v = (x: number, y: number, hh: number): Rule => ({ kind: 'v', box: { x, y, w: 0.002, h: hh } })
const rect = (x: number, y: number, w: number, hh: number): Rule => ({ kind: 'rect', box: { x, y, w, h: hh } })
const tick = (x: number, y: number): Spot => ({ kind: 'tick', box: { x, y, w: 0.026, h: 0.019 } })

function found(label: string, printed: string, kind = 'text', options: string[] = []): Found {
  return { label, printed_text: printed, kind, options, page: 1, box: { x: 0.9, y: 0.9, w: 0.05, h: 0.01 }, option_boxes: [] }
}
const place = (list: Found[], layout: Layout) => anchorByLabel(list, [{ layout, ratio: RATIO }])
const near = (b: Box | null, x: number, y: number, w: number, hh: number, tol = 0.012) => {
  expect(b).not.toBeNull()
  expect(Math.abs(b!.x - x)).toBeLessThan(tol)
  expect(Math.abs(b!.y - y)).toBeLessThan(tol)
  expect(Math.abs(b!.w - w)).toBeLessThan(tol)
  expect(Math.abs(b!.h - hh)).toBeLessThan(tol)
}
const touching = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

describe('label first: right of the label', () => {
  const layout: Layout = {
    spots: [],
    words: [word('NAME:', 0.038, 0.07, 0.056), word('CITY:', 0.5, 0.07, 0.05)],
    rules: [h(0.029, 0.058, 0.94), h(0.038, 0.096, 0.92)],
  }
  it('takes the band between the rules, from the label to the next printed word, and never covers the label', () => {
    const f = found('Name', 'NAME:')
    place([f], layout)
    near(f.box, 0.099, 0.062, 0.39, 0.034, 0.015)
    expect(touching(f.box!, layout.words[0].box)).toBe(false)
    expect(touching(f.box!, layout.words[1].box)).toBe(false)
  })
  it('folds case, spacing and the colon when it finds the label', () => {
    const f = found('Name', 'name')
    place([f], layout)
    expect(f.box).not.toBeNull()
  })
  it('a label that is not printed on the page gets no place, never the reader\'s guess', () => {
    const f = found('Favourite colour', 'FAVOURITE COLOUR:')
    place([f], layout)
    expect(f.box).toBeNull()
  })
  it('a page with no drawn rules is left to the older rule', () => {
    const f = found('Name', 'NAME:')
    const guess = { ...f.box! }
    anchorByLabel([f], [{ layout: { spots: [], words: layout.words }, ratio: RATIO }])
    expect(f.box).toEqual(guess)
  })
})

describe('label first: the cell after a rule that ends the label', () => {
  const layout: Layout = {
    spots: [],
    words: [word('SHIPPING', 0.616, 0.606, 0.08), word('DISCOUNT', 0.607, 0.644, 0.089)],
    rules: [h(0.038, 0.594, 0.923), v(0.707, 0.598, 0.108), h(0.712, 0.632, 0.249), v(0.838, 0.598, 0.031), h(0.712, 0.67, 0.249), v(0.838, 0.637, 0.031), h(0.038, 0.709, 0.923)],
  }
  it('writes in the next cell, not in the label\'s own', () => {
    const a = found('Shipping', 'SHIPPING:', 'number')
    const b = found('Discount', 'DISCOUNT:', 'number')
    place([a, b], layout)
    near(a.box, 0.709, 0.598, 0.129, 0.033)
    near(b.box, 0.709, 0.636, 0.129, 0.033)
  })
})

describe('label first: a label at the top of a tall space', () => {
  it('writes under the label, and stops before a printed word beside it (NOTES must not cover DISCOUNT)', () => {
    const layout: Layout = {
      spots: [],
      words: [word('NOTES:', 0.038, 0.606, 0.062), word('SHIPPING', 0.616, 0.606, 0.08), word('DISCOUNT', 0.607, 0.644, 0.089)],
      rules: [h(0.038, 0.594, 0.923), v(0.707, 0.598, 0.108), h(0.038, 0.709, 0.923)],
    }
    const f = found('Notes', 'NOTES:', 'longtext')
    place([f], layout)
    near(f.box, 0.037, 0.622, 0.565, 0.086, 0.02)
    expect(touching(f.box!, layout.words[2].box)).toBe(false)
  })
})

describe('label first: a box drawn under the label, or over it', () => {
  it('a label above its box: the box under it', () => {
    const layout: Layout = { spots: [], words: [word('Email', 0.1, 0.2, 0.05)], rules: [rect(0.1, 0.22, 0.4, 0.03)] }
    const f = found('Email', 'Email')
    place([f], layout)
    near(f.box, 0.1, 0.22, 0.4, 0.03)
  })
  it('a label under its box (form 08): the box over it, and each label takes the box nearest to it', () => {
    const layout: Layout = {
      spots: [],
      words: [word('First Name', 0.17, 0.167, 0.05), word('Nationality', 0.17, 0.282, 0.05)],
      rules: [rect(0.127, 0.155, 0.2, 0.011), rect(0.127, 0.268, 0.2, 0.012)],
    }
    const a = found('First name', 'First Name')
    const b = found('Nationality', 'Nationality')
    place([a, b], layout)
    near(a.box, 0.127, 0.155, 0.2, 0.011)
    near(b.box, 0.127, 0.268, 0.2, 0.012)
  })
  it('a label printed inside the top left of its box: after the label, never on it', () => {
    const layout: Layout = { spots: [], words: [word('Name of Card Holder', 0.105, 0.31, 0.15)], rules: [rect(0.1, 0.3, 0.6, 0.04)] }
    const f = found('Card holder', 'Name of Card Holder')
    place([f], layout)
    expect(f.box).not.toBeNull()
    expect(f.box!.x).toBeGreaterThanOrEqual(0.255)
    expect(touching(f.box!, layout.words[0].box)).toBe(false)
  })
})

describe('label first: the same label printed twice', () => {
  const layout: Layout = {
    spots: [],
    words: [word('Date:', 0.05, 0.1, 0.05), word('Date:', 0.05, 0.5, 0.05)],
    rules: [h(0.05, 0.12, 0.4), h(0.05, 0.52, 0.4), h(0.05, 0.08, 0.4), h(0.05, 0.48, 0.4)],
  }
  it('the kth box takes the kth label in reading order', () => {
    const a = found('Date opened', 'Date:', 'date')
    const b = found('Date closed', 'Date:', 'date')
    place([a, b], layout)
    expect(a.box!.y).toBeLessThan(0.2)
    expect(b.box!.y).toBeGreaterThan(0.45)
  })
})

describe('label first: a heading over ruled rows', () => {
  const layout: Layout = {
    spots: [],
    words: [word('ITEM', 0.28, 0.376, 0.04), word('QTY', 0.62, 0.376, 0.034)],
    rules: [
      rect(0.029, 0.364, 0.942, 0.3),
      v(0.575, 0.364, 0.3),
      h(0.029, 0.402, 0.942),
      h(0.029, 0.441, 0.942),
      h(0.029, 0.479, 0.942),
      h(0.029, 0.518, 0.942),
    ],
  }
  it('"Item 2" is the Item column on the second row, "Qty" boxes in order go down the Qty column', () => {
    const item2 = found('Item 2', 'ITEM 2:')
    const qtyA = found('Qty', 'QTY', 'number')
    const qtyB = found('Qty', 'QTY', 'number')
    place([item2, qtyA, qtyB], layout)
    near(item2.box, 0.031, 0.443, 0.544, 0.036)
    near(qtyA.box, 0.577, 0.404, 0.39, 0.037, 0.02)
    expect(qtyB.box!.y).toBeGreaterThan(qtyA.box!.y + 0.03)
  })
})

describe('label first: tick squares', () => {
  it('each option takes the square beside its own word', () => {
    const layout: Layout = {
      spots: [tick(0.345, 0.72), tick(0.468, 0.72)],
      words: [word('PAYMENT METHOD:', 0.038, 0.721, 0.17), word('CC', 0.387, 0.721, 0.021), word('CASH', 0.509, 0.721, 0.046)],
      rules: [h(0.038, 0.7, 0.9)],
    }
    const f = found('Payment method', 'PAYMENT METHOD:', 'choice', ['CC', 'Cash'])
    place([f], layout)
    const by = Object.fromEntries(f.option_boxes.map((o) => [o.option, o]))
    expect(Math.abs(by.CC.x - 0.345)).toBeLessThan(0.01)
    expect(Math.abs(by.Cash.x - 0.468)).toBeLessThan(0.01)
  })
  it('a lone square beside its own label is the yes', () => {
    const layout: Layout = { spots: [tick(0.637, 0.068)], words: [word('REPEAT CUSTOMER', 0.679, 0.07, 0.16)], rules: [h(0.038, 0.096, 0.9)] }
    const f = found('Repeat customer', 'REPEAT CUSTOMER', 'choice', ['Yes'])
    place([f], layout)
    expect(f.option_boxes).toHaveLength(1)
    expect(Math.abs(f.option_boxes[0].x - 0.637)).toBeLessThan(0.01)
  })
})

describe('label first: wiring', () => {
  it('a page without drawn rules still goes through the older rule', () => {
    const f = found('Name', 'NAME:')
    anchorAll([f], [{ layout: { spots: [], words: [word('NAME:', 0.038, 0.07)] }, ratio: RATIO }])
    // The older rule finds no spot, so the box is not placed on this page.
    expect(f.box).toBeNull()
  })
})

describe('label first: review fixes', () => {
  const grid: Layout = {
    spots: [],
    words: [word('ITEM', 0.28, 0.376, 0.04), word('QTY', 0.62, 0.376, 0.034)],
    rules: [rect(0.029, 0.364, 0.942, 0.3), v(0.575, 0.364, 0.3), h(0.029, 0.402, 0.942), h(0.029, 0.441, 0.942), h(0.029, 0.479, 0.942), h(0.029, 0.518, 0.942)],
  }
  it('a single "Item" box never lands in the heading row', () => {
    const f = found('Item', 'ITEM', 'text')
    place([f], grid)
    if (f.box) expect(f.box.y).toBeGreaterThan(0.402)
  })
  it('"Item 9" past the last row has no place', () => {
    const f = found('Item 9', 'ITEM 9:', 'text')
    place([f], grid)
    expect(f.box).toBeNull()
  })
  it('a label with its own comb to the right is not a column heading', () => {
    const layout: Layout = {
      spots: [{ kind: 'comb', box: { x: 0.583, y: 0.48, w: 0.356, h: 0.012 }, cells: [0, 1, 2].map((i) => ({ x: 0.583 + i * 0.03, y: 0.48, w: 0.03, h: 0.012 })) }],
      words: [word('ESTATE/STREET', 0.466, 0.478, 0.096)],
      rules: [h(0.583, 0.492, 0.358), h(0.583, 0.478, 0.358), v(0.581, 0.478, 0.048), h(0.255, 0.52, 0.686), h(0.255, 0.55, 0.686), v(0.253, 0.5, 0.06), v(0.94, 0.5, 0.06)],
    }
    const f = found('Estate or street', 'ESTATE/STREET')
    place([f], layout)
    expect(f.box).not.toBeNull()
    expect(f.box!.x).toBeGreaterThan(0.56)
  })
  it('a box holding another printed word is not a place to write', () => {
    const layout: Layout = {
      spots: [],
      words: [word('NAME:', 0.05, 0.3, 0.05), word('PERSONAL DETAILS', 0.06, 0.27, 0.2)],
      rules: [rect(0.04, 0.26, 0.9, 0.03), h(0.05, 0.325, 0.5)],
    }
    const f = found('Name', 'NAME:')
    place([f], layout)
    if (f.box) expect(touching(f.box, layout.words[1].box)).toBe(false)
  })
  it('options are found by their own words when the question is not printed', () => {
    const layout: Layout = {
      spots: [tick(0.345, 0.72), tick(0.468, 0.72)],
      words: [word('MALE', 0.387, 0.721, 0.04), word('FEMALE', 0.509, 0.721, 0.06)],
      rules: [h(0.038, 0.7, 0.9)],
    }
    const f = found('Gender', 'GENDER', 'choice', ['Male', 'Female'])
    place([f], layout)
    expect(f.option_boxes).toHaveLength(2)
  })
  it('a label printed after its dots takes the dots before it', () => {
    const layout: Layout = {
      spots: [{ kind: 'line', box: { x: 0.1, y: 0.2, w: 0.3, h: 0.012 }, dots: true } as Spot],
      words: [word('(ACCOUNT NAME)', 0.41, 0.2, 0.15)],
      rules: [h(0.1, 0.213, 0.3), h(0.05, 0.4, 0.9)],
    }
    const f = found('Account name', '(ACCOUNT NAME)')
    place([f], layout)
    expect(f.box).not.toBeNull()
    expect(f.box!.x + f.box!.w).toBeLessThan(0.41)
  })
})
