// Where each answer goes on a real form's page: found on the page itself (lines, boxes, letter cells,
// tick squares) and matched to each box's printed label, never just the reading service's guess.
import { describe, expect, it } from 'vitest'
import { anchor, findSpots, layoutFrom, leaderSpots, type Found, type Layout, type Spot, type Word } from '../../src/features/forms/layout'
import { normalise, type RawField, type RawForm } from '../../src/features/forms/normalise'
import { tickedFor } from '../../src/features/forms/realPage'
import { fitsBoxes, inBoxes, rowsOf } from '../../src/features/forms/cells'
import type { Box, FieldDef } from '../../src/types'

// ── A page drawn in memory, white, with black ink ──

const W = 800
const H = 1000
function page() {
  const data = new Uint8ClampedArray(W * H * 4).fill(255)
  const ink = (x0: number, y0: number, x1: number, y1: number) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) data.fill(0, (y * W + x) * 4, (y * W + x) * 4 + 3)
  }
  const outline = (x0: number, y0: number, x1: number, y1: number) => {
    ink(x0, y0, x1, y0 + 1)
    ink(x0, y1 - 1, x1, y1)
    ink(x0, y0, x0 + 1, y1)
    ink(x1 - 1, y0, x1, y1)
  }
  return { img: { data, width: W, height: H }, ink, outline }
}
const near = (b: Box, x: number, y: number) => Math.abs(b.x - x / W) < 0.01 && Math.abs(b.y - y / H) < 0.01

describe('finding the places to write on a page', () => {
  it('a box, a tick square, a row of letter cells, and a line after its label', () => {
    const { img, ink, outline } = page()
    outline(100, 100, 500, 140) // a box to write in
    outline(100, 200, 118, 218) // a tick square
    for (let i = 0; i < 6; i++) outline(100 + i * 24, 300, 124 + i * 24, 324) // six letter cells, sharing walls
    ink(100, 420, 160, 432) // a label…
    ink(100, 440, 600, 441) // …above the start of its line
    const spots = findSpots(img)
    const of = (kind: Spot['kind']) => spots.filter((s) => s.kind === kind)
    expect(of('box').some((s) => near(s.box, 102, 102))).toBe(true)
    expect(of('tick').some((s) => near(s.box, 102, 202))).toBe(true)
    const comb = of('comb')
    expect(comb).toHaveLength(1)
    expect(comb[0].cells).toHaveLength(6)
    // The writing goes above the line, after the label.
    const line = of('line')
    expect(line).toHaveLength(1)
    expect(line[0].box.x).toBeGreaterThan(160 / W)
    expect(line[0].box.y + line[0].box.h).toBeLessThanOrEqual(440 / H)
  })

  it('the hole in a letter is not a tick square; a thick bar is not a line', () => {
    const { img, ink } = page()
    // A ring (like an "o"): round inside, so not a box.
    for (let y = 0; y < 30; y++) for (let x = 0; x < 30; x++) {
      const d = Math.hypot(x - 15, y - 15)
      if (d > 9 && d < 15) ink(300 + x, 300 + y, 300 + x, 300 + y)
    }
    ink(100, 600, 700, 630) // a coloured header bar
    expect(findSpots(img)).toEqual([])
  })

  it('letter cells printed in light grey, with a grey hint in each (“D D M M”), are found too', () => {
    const { img } = page()
    const grey = (x0: number, y0: number, x1: number, y1: number, v: number) => {
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) data(x, y, v)
    }
    const data = (x: number, y: number, v: number) => img.data.fill(v, (y * W + x) * 4, (y * W + x) * 4 + 3)
    for (let i = 0; i < 4; i++) {
      const x = 300 + i * 24
      grey(x, 300, x + 24, 301, 205)
      grey(x, 323, x + 24, 324, 205)
      grey(x, 300, x + 1, 324, 205)
      grey(x + 23, 300, x + 24, 324, 205)
      grey(x + 8, 306, x + 15, 318, 215) // the faint hint letter
    }
    const comb = findSpots(img).filter((s) => s.kind === 'comb')
    expect(comb).toHaveLength(1)
    expect(comb[0].cells).toHaveLength(4)
  })

  it('a line typed as dots in the PDF’s text: exactly where the dots are on the page', () => {
    const { img, ink } = page()
    ink(100, 500, 150, 512) // "DATE:" (tall letters)
    for (let x = 160; x < 400; x += 8) ink(x, 510, x + 2, 512) // the dots, on the line
    // The text's guess starts and ends a little off; a line found in the picture there is the same one.
    const spots = leaderSpots([box(0.21, 0.5, 0.3, 0.012)], [spot('line', box(0.2, 0.49, 0.3, 0.02)), spot('box', box(0.6, 0.1, 0.2, 0.05))], img)
    const lines = spots.filter((s) => s.kind === 'line')
    expect(lines).toHaveLength(1)
    expect(lines[0].box.x).toBeCloseTo(160 / W, 2)
    expect(lines[0].box.x + lines[0].box.w).toBeCloseTo(395 / W, 2)
    expect(lines[0].box.y + lines[0].box.h).toBeCloseTo(0.512, 3)
    expect(spots.some((s) => s.kind === 'box')).toBe(true)
  })

  it('pieces of dots on one row are one line; a few dots in a sentence are not', () => {
    const lines = leaderSpots([box(0.1, 0.5, 0.05, 0.01), box(0.155, 0.5, 0.2, 0.01), box(0.6, 0.7, 0.01, 0.01)], [])
    expect(lines).toHaveLength(1)
    expect(lines[0].box.x).toBe(0.1)
    expect(lines[0].box.w).toBeCloseTo(0.255, 4)
  })

  it('rows of cells directly under each other (first name, middle name, surname) are each their own place', () => {
    const { img, outline } = page()
    for (const y of [300, 326, 352]) for (let i = 0; i < 10; i++) outline(200 + i * 24, y, 224 + i * 24, y + 24)
    const comb = findSpots(img).filter((s) => s.kind === 'comb')
    expect(comb).toHaveLength(3)
    expect(comb.map((c) => c.cells?.length)).toEqual([10, 10, 10])
    expect(comb[0].box.y + comb[0].box.h).toBeLessThanOrEqual(comb[1].box.y + 0.003)
  })

  it('a short first row and a longer one under it are two places too', () => {
    const { img, outline } = page()
    for (let i = 0; i < 4; i++) outline(300 + i * 24, 300, 324 + i * 24, 324)
    for (let i = 0; i < 8; i++) outline(204 + i * 24, 330, 228 + i * 24, 354)
    const comb = findSpots(img).filter((s) => s.kind === 'comb')
    expect(comb.map((c) => c.cells?.length)).toEqual([4, 8])
  })

  it('a pale box with only its underline drawn, beside leader dots typed in the text: the dots stop where the box starts', () => {
    const { img, ink } = page()
    ink(500, 600, 600, 601) // the box's underline
    // The text says the dots run into the box (its width is a guess), and the box itself is typed as underscores.
    const dots = leaderSpots([box(0.15, 0.59, 0.5, 0.01), box(0.625, 0.59, 0.125, 0.01)], [spot('line', box(0.625, 0.58, 0.125, 0.02))], img).filter((s) => s.kind === 'line')
    expect(dots).toHaveLength(2)
    const [leader, writing] = dots.sort((a, b) => a.box.x - b.box.x)
    expect(leader.dots).toBe(true)
    expect(leader.box.x + leader.box.w).toBeLessThanOrEqual(writing.box.x + 0.001)
  })
})

describe('a page with too many places keeps the hardest to find again', () => {
  it('letter cells and tick squares first, then boxes, then lines; cells in whole rows', () => {
    const sent = [
      ...Array.from({ length: 450 }, (_, i) => ({ kind: 'line', box: box(0.1, 0.001 + i * 0.002, 0.3, 0.0015) })),
      ...Array.from({ length: 100 }, (_, i) => ({ kind: 'box', box: box(0.5, 0.001 + i * 0.002, 0.3, 0.0015) })),
      { kind: 'comb', box: box(0.2, 0.9, 0.4, 0.01), cells: Array.from({ length: 30 }, (_, i) => box(0.2 + i * 0.01, 0.9, 0.01, 0.01)) },
    ]
    const layout = layoutFrom({ spots: sent, words: [] })!
    expect(layout.spots).toHaveLength(500)
    expect(layout.spots.some((s) => s.kind === 'comb')).toBe(true)
    expect(layout.spots.filter((s) => s.kind === 'box')).toHaveLength(100)
    expect(layout.spots.filter((s) => s.kind === 'line')).toHaveLength(399)
    // Three rows of 30 cells in one comb sent by an older page: two whole rows are kept, not 80 cells.
    const cells = [0.1, 0.2, 0.3].flatMap((y) => Array.from({ length: 30 }, (_, i) => box(0.05 + i * 0.02, y, 0.02, 0.02)))
    const kept = layoutFrom({ spots: [{ kind: 'comb', box: box(0.05, 0.1, 0.6, 0.22), cells }], words: [] })!.spots[0].cells!
    expect(kept).toHaveLength(60)
    expect(kept.every((c) => c.y <= 0.2)).toBe(true)
  })
})

// ── Matching each box to its place ──

const box = (x: number, y: number, w: number, h: number): Box => ({ x, y, w, h })
const word = (text: string, b: Box): Word => ({ text, box: b })
const spot = (kind: Spot['kind'], b: Box, cells?: number): Spot => ({ kind, box: b, ...(cells ? { cells: Array.from({ length: cells }, (_, i) => box(b.x + (i * b.w) / cells, b.y, b.w / cells, b.h)) } : {}) })
const found = (label: string, kind: string, more: Partial<Found> = {}): Found => ({ label, printed_text: label, kind, options: [], page: 1, box: null, option_boxes: [], ...more })
const on = (layout: Layout, list: Found[]) => {
  anchor(list, [{ layout, ratio: 1.4 }])
  return list
}

describe('each box in the place its label says', () => {
  it('a row of cells under its label, whatever the guess said', () => {
    const cells = spot('comb', box(0.55, 0.3, 0.3, 0.02), 11)
    const [mobile] = on({ words: [word('Mobile Number', box(0.55, 0.28, 0.12, 0.012))], spots: [cells, spot('comb', box(0.55, 0.4, 0.3, 0.02), 11)] }, [found('Mobile number', 'phone', { printed_text: 'Mobile Number', box: box(0.5, 0.4, 0.3, 0.03) })])
    expect(mobile.box).toEqual(cells.box)
    expect(mobile.cells).toHaveLength(11)
  })

  it('the same label printed three times: each box takes its own, in the order they are printed', () => {
    const label = 'Please indicate account number'
    const ys = [0.3, 0.45, 0.6]
    const layout: Layout = { words: ys.map((y) => word(label, box(0.18, y, 0.22, 0.009))), spots: ys.map((y) => spot('comb', box(0.11, y + 0.02, 0.34, 0.017), 14)) }
    // Guesses a section off, as the reading service's can be.
    const list = on(layout, ['Main', 'Linked', 'Dollar'].map((n, i) => found(`${n} account number`, 'account', { printed_text: label, box: box(0.06, ys[(i + 1) % 3], 0.37, 0.03) })))
    expect(list.map((f) => f.box!.y)).toEqual([0.32, 0.47, 0.62])
  })

  it('a label printed on its own wins over the same word inside another (“Address”, “E-mail Address”)', () => {
    const layout: Layout = {
      words: [word('Address', box(0.55, 0.4, 0.06, 0.01)), word('E-mail', box(0.55, 0.59, 0.05, 0.01)), word('Address', box(0.61, 0.59, 0.06, 0.01))],
      spots: [spot('comb', box(0.54, 0.42, 0.39, 0.05), 45), spot('comb', box(0.54, 0.61, 0.39, 0.036), 30)],
    }
    const [address, email] = on(layout, [found('Address', 'address', { box: box(0.52, 0.56, 0.4, 0.08) }), found('E-mail address', 'email', { printed_text: 'E-mail Address' })])
    expect(address.box!.y).toBe(0.42)
    expect(email.box!.y).toBe(0.61)
  })

  it('a line after its label, and one split between two labels', () => {
    const layout: Layout = {
      words: [word('Telephone (Home)', box(0.06, 0.67, 0.11, 0.01)), word('Mobile', box(0.28, 0.67, 0.04, 0.01))],
      spots: [spot('line', box(0.17, 0.665, 0.1, 0.02)), spot('line', box(0.32, 0.665, 0.17, 0.02)), spot('line', box(0.1, 0.71, 0.4, 0.02))],
    }
    const [home, mobile] = on(layout, [found('Telephone (home)', 'phone', { printed_text: 'Telephone (Home)' }), found('Mobile', 'phone')])
    expect(home.box!.x).toBe(0.17)
    expect(mobile.box!.x).toBe(0.32)
  })

  it('each option’s tick square: beside its words, or just above them', () => {
    const layout: Layout = {
      words: [
        word('Gender:', box(0.05, 0.47, 0.05, 0.01)),
        word('Male', box(0.12, 0.47, 0.03, 0.01)),
        word('Female', box(0.18, 0.47, 0.04, 0.01)),
        word('MasterCard Verve', box(0.4, 0.47, 0.1, 0.01)),
        word('Verve', box(0.55, 0.47, 0.04, 0.01)),
        word('<1yr', box(0.7, 0.5, 0.03, 0.01)),
      ],
      spots: [spot('tick', box(0.152, 0.466, 0.012, 0.012)), spot('tick', box(0.222, 0.466, 0.012, 0.012)), spot('tick', box(0.503, 0.466, 0.012, 0.012)), spot('tick', box(0.593, 0.466, 0.012, 0.012)), spot('tick', box(0.705, 0.48, 0.012, 0.012))],
    }
    const [gender, card, years] = on(layout, [
      found('Gender', 'choice', { printed_text: 'Gender:', options: ['Male', 'Female'] }),
      found('Card', 'choice', { printed_text: 'Card', options: ['MasterCard Verve', 'Verve'] }),
      found('Years', 'choice', { printed_text: 'Years', options: ['<1yr'] }),
    ])
    const tick = (f: Found, o: string) => f.option_boxes.find((b) => b.option === o)?.x
    expect([tick(gender, 'Male'), tick(gender, 'Female')]).toEqual([0.152, 0.222])
    expect([tick(card, 'MasterCard Verve'), tick(card, 'Verve')]).toEqual([0.503, 0.593])
    expect(tick(years, '<1yr')).toBe(0.705)
  })

  it('a date in groups of cells (DD MM YYYY) with “Date” printed over the middle: all eight cells', () => {
    const layout: Layout = {
      words: [word('Date', box(0.353, 0.757, 0.031, 0.008))],
      spots: [spot('comb', box(0.297, 0.775, 0.04, 0.013), 2), spot('comb', box(0.349, 0.775, 0.04, 0.013), 2), spot('comb', box(0.4, 0.775, 0.08, 0.013), 4)],
    }
    const [date] = on(layout, [found('Signatory date', 'date', { printed_text: 'Date', box: box(0.33, 0.76, 0.2, 0.02) })])
    expect(date.cells).toHaveLength(8)
    expect(date.box!.x).toBe(0.297)
  })

  it('a yes or no question asked by one square on its own: the square is the “yes”', () => {
    const layout: Layout = { words: [word('US Dollar Domiciliary Account', box(0.11, 0.55, 0.22, 0.012))], spots: [spot('tick', box(0.34, 0.549, 0.015, 0.012))] }
    const [usd] = on(layout, [found('US dollar account', 'yes_no', { printed_text: 'US Dollar Domiciliary Account' })])
    expect(usd.option_boxes.map((b) => [b.option, b.x])).toEqual([['Yes', 0.34]])
  })

  it('a box on the label’s own line wins over one just below the label', () => {
    // "Date of birth ▭" with a second box just under the label, which belongs to the row below.
    const layout: Layout = {
      words: [word('Date of birth', box(0.1, 0.3, 0.1, 0.01)), word('Town', box(0.1, 0.34, 0.05, 0.01))],
      spots: [spot('comb', box(0.1, 0.312, 0.2, 0.012), 8), spot('comb', box(0.26, 0.296, 0.2, 0.014), 8)],
    }
    const [birth] = on(layout, [found('Date of birth', 'text', { printed_text: 'Date of birth' })])
    expect(birth.box!.x).toBe(0.26)
  })

  it('a box just before the label is the label on its left’s: the one after it is this label’s', () => {
    const layout: Layout = {
      words: [word('Town', box(0.05, 0.3, 0.04, 0.01)), word('LGA', box(0.5, 0.3, 0.04, 0.01))],
      spots: [spot('comb', box(0.2, 0.298, 0.29, 0.014), 10), spot('comb', box(0.6, 0.298, 0.24, 0.014), 8)],
    }
    const [town, lga] = on(layout, [found('Town', 'text'), found('LGA', 'text')])
    expect(town.box!.x).toBe(0.2)
    expect(lga.box!.x).toBe(0.6)
    // Alone, a label with nothing after it still takes the box printed just before it.
    const [only] = on({ words: [word('(ACCOUNT NAME)', box(0.5, 0.3, 0.12, 0.01))], spots: [spot('line', box(0.2, 0.296, 0.29, 0.016))] }, [found('Account name', 'name', { printed_text: '(ACCOUNT NAME)' })])
    expect(only.box!.x).toBe(0.2)
  })

  it('a box at the end of leader dots is the answer, not the dots', () => {
    const dots: Spot = { kind: 'line', dots: true, box: box(0.15, 0.288, 0.5, 0.016) }
    const writing = spot('line', box(0.671, 0.288, 0.149, 0.016))
    const layout: Layout = { words: [word('Salary', box(0.1, 0.294, 0.04, 0.01)), word('N', box(0.655, 0.294, 0.01, 0.01))], spots: [dots, writing] }
    const [salary] = on(layout, [found('Salary', 'money')])
    expect(salary.box).toEqual(writing.box)
    // Dots with nothing at their end are still a line to write on.
    const [lone] = on({ words: layout.words.slice(0, 1), spots: [dots] }, [found('Salary', 'money')])
    expect(lone.box).toEqual(dots.box)
  })

  it('a frame round a whole section is not a place to write', () => {
    const frame = spot('box', box(0.05, 0.4, 0.9, 0.06))
    const layout: Layout = {
      words: [word('Other specify', box(0.3, 0.44, 0.08, 0.01))],
      spots: [frame, spot('tick', box(0.2, 0.42, 0.02, 0.012)), spot('tick', box(0.5, 0.42, 0.02, 0.012)), spot('line', box(0.4, 0.43, 0.3, 0.02))],
    }
    const [other] = on(layout, [found('Other', 'text', { printed_text: 'Other specify' })])
    expect(other.box).toEqual(box(0.4, 0.43, 0.3, 0.02))
  })

  it('one label for a row of boxes (2022, 2023, 2024): each takes the next box along the row', () => {
    const layout: Layout = {
      words: [word('Salary', box(0.1, 0.3, 0.05, 0.01))],
      spots: [spot('line', box(0.46, 0.29, 0.14, 0.02)), spot('line', box(0.62, 0.29, 0.12, 0.02)), spot('line', box(0.75, 0.29, 0.12, 0.02))],
    }
    const list = on(layout, [2022, 2023, 2024].map((y) => found(`Salary ${y}`, 'money', { printed_text: 'Salary' })))
    expect(list.map((f) => f.box?.x)).toEqual([0.46, 0.62, 0.75])
  })

  it('an address takes the rows of cells under its first row; a phone number takes only its own', () => {
    const rows = [0.3, 0.3 + 0.0135, 0.3 + 0.027].map((y) => spot('comb', box(0.25, y, 0.6, 0.012), 20))
    const layout: Layout = { words: [word('Address', box(0.05, 0.3, 0.06, 0.01))], spots: rows }
    const [address] = on(layout, [found('Address', 'address')])
    expect(address.cells).toHaveLength(60)
    const [phone] = on({ words: [word('Phone', box(0.05, 0.3, 0.05, 0.01))], spots: rows.map((r) => ({ ...r })) }, [found('Phone', 'phone')])
    expect(phone.cells).toHaveLength(20)
  })

  describe('leader dots lead to a box only when it is that label’s own', () => {
    const dots = (x: number, w: number, y = 0.3): Spot => ({ kind: 'line', dots: true, box: box(x, y - 0.006, w, 0.016) })

    it('two labels with dots each: every label keeps its own dots', () => {
      const layout: Layout = { words: [word('Town', box(0.05, 0.3, 0.04, 0.01)), word('LGA', box(0.405, 0.3, 0.03, 0.01))], spots: [dots(0.1, 0.3), dots(0.44, 0.35)] }
      const [town, lga] = on(layout, [found('Town', 'text'), found('LGA', 'text')])
      expect(town.box!.x).toBe(0.1)
      expect(lga.box!.x).toBe(0.44)
    })

    it('a short label printed after the dots (an “Age” not asked for) stops them leading on', () => {
      const layout: Layout = { words: [word('Surname', box(0.05, 0.3, 0.06, 0.01)), word('Age', box(0.46, 0.3, 0.03, 0.01))], spots: [dots(0.12, 0.33), spot('line', box(0.5, 0.294, 0.2, 0.016))] }
      const [surname] = on(layout, [found('Surname', 'name')])
      expect(surname.box!.x).toBe(0.12)
    })

    it('a tall box at the end of the dots (a photo) is not the answer', () => {
      const layout: Layout = { words: [word('Signature', box(0.05, 0.3, 0.08, 0.01))], spots: [dots(0.15, 0.3), spot('box', box(0.47, 0.25, 0.2, 0.12))] }
      const [sign] = on(layout, [found('Signature', 'text')])
      expect(sign.box!.x).toBe(0.15)
    })

    it('blanks typed as underscores are lines, not dots, so three in a row are not chained', () => {
      const runs = [box(0.1, 0.3, 0.2, 0.01), box(0.35, 0.3, 0.2, 0.01), box(0.6, 0.3, 0.2, 0.01)].map((b) => ({ ...b, dots: false }))
      const lines = leaderSpots(runs, [])
      expect(lines).toHaveLength(3)
      expect(lines.some((l) => l.dots)).toBe(false)
      // Dots, and runs that don't say, are dots.
      expect(leaderSpots([box(0.1, 0.3, 0.2, 0.01)], [])[0].dots).toBe(true)
    })
  })

  it('an address takes the rows under it, but not a row with its own label; a name takes a second row with none', () => {
    const rows = [0.3, 0.3 + 0.0135, 0.3 + 0.027].map((y) => spot('comb', box(0.25, y, 0.6, 0.012), 20))
    const layout: Layout = { words: [word('Address', box(0.05, 0.3, 0.06, 0.01)), word('City', box(0.05, 0.3135, 0.04, 0.01)), word('State', box(0.05, 0.327, 0.05, 0.01))], spots: rows }
    const [address, city, state] = on(layout, [found('Address', 'address'), found('City', 'text'), found('State', 'text')])
    expect(address.cells).toHaveLength(20)
    expect(city.box!.y).toBe(0.3135)
    expect(state.box!.y).toBe(0.327)
    const two = [0.3, 0.3 + 0.0135].map((y) => spot('comb', box(0.25, y, 0.6, 0.012), 20))
    const [name] = on({ words: [word('Full name', box(0.05, 0.3, 0.08, 0.01))], spots: two }, [found('Full name', 'name')])
    expect(name.cells).toHaveLength(40)
  })

  it('a box just before the label is not penalised for a line after a word that follows the label', () => {
    // "I, ……… (ACCOUNT NAME) of ………": the name goes before its label; the line after “of” is not the label’s.
    const layout: Layout = {
      words: [word('I,', box(0.05, 0.3, 0.02, 0.01)), word('(ACCOUNT NAME)', box(0.5, 0.3, 0.12, 0.01)), word('of', box(0.64, 0.3, 0.02, 0.01))],
      spots: [spot('line', box(0.1, 0.296, 0.39, 0.016)), spot('line', box(0.7, 0.296, 0.25, 0.016))],
    }
    const [name] = on(layout, [found('Account name', 'name', { printed_text: '(ACCOUNT NAME)' })])
    expect(name.box!.x).toBe(0.1)
  })

  it('a label printed twice, asked three times: the third gets no place (never one that is not its row)', () => {
    const layout: Layout = {
      words: [word('Date', box(0.1, 0.3, 0.04, 0.01)), word('Date', box(0.1, 0.5, 0.04, 0.01))],
      spots: [spot('line', box(0.2, 0.296, 0.2, 0.016)), spot('line', box(0.2, 0.496, 0.2, 0.016)), spot('line', box(0.1, 0.32, 0.3, 0.016))],
    }
    const list = on(layout, [found('Date one', 'date', { printed_text: 'Date' }), found('Date two', 'date', { printed_text: 'Date' }), found('Date three', 'date', { printed_text: 'Date' })])
    expect(list.map((f) => f.box?.y)).toEqual([0.296, 0.496, undefined])
  })

  it('boxes sharing a label along a row go left to right in the order listed, whatever the guesses said', () => {
    const layout: Layout = {
      words: [word('Salary', box(0.1, 0.3, 0.05, 0.01))],
      spots: [spot('line', box(0.46, 0.29, 0.14, 0.02)), spot('line', box(0.62, 0.29, 0.12, 0.02)), spot('line', box(0.75, 0.29, 0.12, 0.02))],
    }
    const list = on(layout, [2022, 2023, 2024].map((y, i) => found(`Salary ${y}`, 'money', { printed_text: 'Salary', box: box(0.8 - i * 0.15, 0.3, 0.1, 0.02) })))
    expect(list.map((f) => f.box?.x)).toEqual([0.46, 0.62, 0.75])
  })

  it('a date in groups, its label not found: the guess still picks the first group, and the cells go left to right', () => {
    const layout: Layout = { words: [word('Branch', box(0.1, 0.1, 0.05, 0.01))], spots: [spot('comb', box(0.2, 0.3, 0.08, 0.013), 4), spot('comb', box(0.1, 0.3, 0.04, 0.013), 2), spot('comb', box(0.15, 0.3, 0.04, 0.013), 2)] }
    const [date] = on(layout, [found('Form date', 'date', { box: box(0.095, 0.295, 0.19, 0.025) })])
    expect(date.cells).toHaveLength(8)
    expect(date.box!.x).toBe(0.1)
    expect(date.cells!.map((c) => c.x)).toEqual([...date.cells!.map((c) => c.x)].sort((a, b) => a - b))
  })

  it('on a page with no words nothing proves the next row has no label: a name takes only its own row', () => {
    const rows = [0.3, 0.3135, 0.327].map((y) => spot('comb', box(0.25, y, 0.6, 0.012), 20))
    const [first] = on({ words: [], spots: rows }, [found('First name', 'name', { box: box(0.25, 0.3, 0.6, 0.012) })])
    expect(first.cells).toHaveLength(20)
    expect(first.box!.y).toBe(0.3)
  })

  it('boxes sharing a label along a row: the kth takes the kth place on the row, or none', () => {
    const layout: Layout = {
      words: [word('Pension', box(0.1, 0.3, 0.05, 0.01)), word('2023', box(0.62, 0.26, 0.04, 0.01))],
      spots: [spot('line', box(0.46, 0.29, 0.14, 0.02)), spot('line', box(0.62, 0.29, 0.12, 0.02)), spot('line', box(0.75, 0.29, 0.12, 0.02))],
    }
    // Another box already has the middle place (the heading over it is its label).
    const list = on(layout, [found('Heading', 'text', { printed_text: '2023' }), ...[2022, 2023, 2024].map((y) => found(`Pension ${y}`, 'money', { printed_text: 'Pension' }))])
    expect(list.map((f) => f.box?.x)).toEqual([0.62, 0.46, undefined, 0.75])
  })

  it('a currency mark with equals signs (=N=) between dots and their box does not stop them', () => {
    const layout: Layout = { words: [word('Total', box(0.05, 0.3, 0.05, 0.01)), word('=N=', box(0.57, 0.3, 0.03, 0.01))], spots: [{ kind: 'line', dots: true, box: box(0.12, 0.294, 0.44, 0.016) }, spot('line', box(0.6, 0.294, 0.2, 0.016))] }
    const [total] = on(layout, [found('Total', 'money')])
    expect(total.box!.x).toBe(0.6)
  })

  it('a photo has no words: the guess moves onto the place it overlaps', () => {
    const line = spot('line', box(0.2, 0.3, 0.4, 0.02))
    const [occupation] = on({ words: [], spots: [line, spot('line', box(0.2, 0.5, 0.4, 0.02))] }, [found('Occupation', 'text', { box: box(0.25, 0.295, 0.3, 0.03) })])
    expect(occupation.box).toEqual(line.box)
  })

  it('a label that isn’t on the page, and no place under the guess: no place at all (never the guess; staff put it on the page)', () => {
    const [f] = on({ words: [word('Branch', box(0.1, 0.1, 0.05, 0.01))], spots: [] }, [found('Occupation', 'text', { box: box(0.25, 0.3, 0.3, 0.03) })])
    expect(f.box).toBeNull()
  })
})

describe('what the browser sends is checked', () => {
  it('only known kinds, boxes on the page, and not too many', () => {
    const layout = layoutFrom({
      spots: [{ kind: 'line', box: box(0.1, 0.1, 0.3, 0.02) }, { kind: 'script', box: box(0.1, 0.1, 0.3, 0.02) }, { kind: 'box', box: box(1.2, 0.1, 0.3, 0.02) }, ...Array(600).fill({ kind: 'line', box: box(0.5, 0.5, 0.3, 0.01) })],
      words: [{ text: 'Name\u0000<b>', box: box(0.1, 0.1, 0.05, 0.01) }, { text: 42, box: box(0.1, 0.1, 0.05, 0.01) }],
    })
    expect(layout?.spots[0]).toEqual({ kind: 'line', box: box(0.1, 0.1, 0.3, 0.02) })
    expect(layout?.spots.length).toBeLessThanOrEqual(500)
    expect(layout?.spots.some((s) => s.box.x > 1)).toBe(false)
    expect(layout?.words).toEqual([{ text: 'Name <b>', box: box(0.1, 0.1, 0.05, 0.01) }])
    expect(layoutFrom('nonsense')).toBeUndefined()
  })
})

describe('on the form', () => {
  const raw = (fields: Partial<RawField>[]): RawForm => ({
    form_name: 'Debit card', institution: null, summary: 'A test.', readable: true, problems: [], identity_needed: false, identity_reason: null,
    sections: [{ title: 'Details', fields: fields.map((f) => ({ label: 'x', printed_text: '', kind: 'text', who_fills: 'customer', sensitive: 'none', required: true, options: [], question: '', simpler: '', ask_for: null, page: 1, box: null, option_boxes: [], ...f }) as RawField) }],
  })

  it('letter cells and every option’s square are kept with the detail', () => {
    const layout: Layout = {
      words: [word('Mobile Number', box(0.55, 0.28, 0.12, 0.012)), word('Account type', box(0.1, 0.1, 0.1, 0.01)), word('Savings', box(0.1, 0.12, 0.05, 0.01)), word('Current', box(0.2, 0.12, 0.05, 0.01))],
      spots: [spot('comb', box(0.55, 0.3, 0.3, 0.02), 11), spot('tick', box(0.152, 0.119, 0.012, 0.012)), spot('tick', box(0.252, 0.119, 0.012, 0.012))],
    }
    const r = normalise(raw([{ label: 'Mobile number', printed_text: 'Mobile Number', kind: 'phone' }, { label: 'Account type', printed_text: 'Account type', kind: 'multi_choice', options: ['Savings', 'Current'] }]), 'x', [{ w: 1000, h: 1400, layout }])
    if (!r.ok) throw new Error(r.problems.join())
    expect(r.form.pages).toEqual([{ w: 1000, h: 1400 }])
    expect(r.form.fields.find((d) => d.key === 'phone')?.place?.cells).toHaveLength(11)
    expect(Object.keys(r.form.fields.find((d) => d.key === 'accountType')?.place?.ticks ?? {})).toEqual(['Savings', 'Current'])
  })

  it('an answer written one letter to a cell, and the squares ticked for it', () => {
    const def = (kind: FieldDef['kind']) => ({ key: 'k', label: 'K', kind, route: 'ai', required: true, critical: false }) as FieldDef
    // n cells in rows of `per`.
    const cells = (n: number, per = n) => Array.from({ length: n }, (_, i) => box(0.1 + (i % per) * 0.02, 0.5 + Math.floor(i / per) * 0.02, 0.02, 0.02))
    const text = (got: (string | undefined)[] | undefined) => got && Array.from({ length: got.length }, (_, i) => got[i] ?? '_').join('')
    expect(text(inBoxes(def('date'), '12/03/1990', cells(8)))).toBe('12031990')
    expect(text(inBoxes(def('date'), '12/03/1990', cells(6)))).toBe('120390')
    expect(text(inBoxes(def('phone'), '0803 123 4567', cells(11)))).toBe('08031234567')
    expect(text(inBoxes(def('text'), 'Ada Eze', cells(15)))).toBe('ADA_EZE')
    expect(text(inBoxes(def('email'), 'ada@mail.com', cells(30)))).toBe('ada@mail.com')
    const ticks = { Savings: box(0, 0, 0.01, 0.01), Current: box(0, 0, 0.01, 0.01) }
    expect(tickedFor(ticks, 'Current')).toEqual(['Current'])
    expect(tickedFor(ticks, 'Savings and current, please')).toEqual(['Savings', 'Current'])
    expect(tickedFor(ticks, 'Neither')).toEqual([])
  })
})

describe('writing in letter boxes, row by row', () => {
  const def = (kind: FieldDef['kind'], n = 0, per = n) => ({ key: 'k', label: 'K', kind, route: 'ai', required: true, critical: false, ...(n ? { place: { page: 1, box: box(0, 0, 1, 1), cells: Array.from({ length: n }, (_, i) => box(0.1 + (i % per) * 0.02, 0.5 + Math.floor(i / per) * 0.02, 0.02, 0.02)) } } : {}) }) as FieldDef
  const rows = (d: FieldDef, value: string) => {
    const got = inBoxes(d, value, d.place!.cells!)
    if (!got) return undefined
    const per = rowsOf(d.place!.cells!)
    return per.map((r) => r.map((i) => got[i] ?? '_').join('').replace(/_+$/, ''))
  }

  it('a word goes whole onto the next row, never split between two', () => {
    expect(rows(def('text', 30, 15), 'Oyerinde Emmanuel')).toEqual(['OYERINDE', 'EMMANUEL'])
  })

  it('a number goes on one row when a row is long enough (a first row after a label is short)', () => {
    const gsm = { ...def('phone'), place: { page: 1, box: box(0, 0, 1, 1), cells: [...Array.from({ length: 9 }, (_, i) => box(0.3 + i * 0.02, 0.5, 0.02, 0.02)), ...Array.from({ length: 15 }, (_, i) => box(0.1 + i * 0.02, 0.53, 0.02, 0.02))] } } as FieldDef
    expect(rows(gsm, '09020445004')).toEqual(['', '09020445004'])
  })

  it('an address is laid out by words, shortened the usual way when it is too long', () => {
    expect(rows(def('address', 45, 15), '27 Olumore Street, Ojodu Bridge, Abeokuta, Ogun State')).toEqual(['27_OLUMORE_ST', 'OJODU_BRIDGE', 'ABEOKUTA_OGUN'])
  })

  it('too long even so: it doesn’t fit, so Assisa can ask for a shorter one', () => {
    const card = def('text', 24, 15)
    expect(fitsBoxes(card, 'Emmanuel Oyerinde Oluwatosin')).toBe(false)
    expect(fitsBoxes(card, 'Emmanuel Oyerinde')).toBe(true)
    expect(fitsBoxes(def('text'), 'Anything at all, there are no boxes')).toBe(true)
  })

  it('accents and commas are left out, as by hand', () => {
    expect(rows(def('text', 30, 30), 'Emmanuel Oyerinde, olúwátósin')).toEqual(['EMMANUEL_OYERINDE_OLUWATOSIN'])
  })
})
