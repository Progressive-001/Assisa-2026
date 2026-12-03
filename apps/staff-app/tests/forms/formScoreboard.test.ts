// The free tools that measure how well the paid form reader finds the boxes on a real blank form
// (scripts/form-test): the overlap maths, how readings are matched to an answer key, the scores, and
// the guard that stops the one paid step from spending without being asked or past its budget.
import { describe, expect, it } from 'vitest'
import { area, iou, overlap, tidy } from '../../scripts/form-test/geometry.ts'
import { charged, chargeFor, DEFAULT_BUDGET, emptyLedger, mayRead, mayStart, UNKNOWN_COST, WORST_CASE_READING, type Start } from '../../scripts/form-test/budget.ts'
import { draftPage } from '../../scripts/form-test/draft.ts'
import { inReadingOrder, kindOfField, longestRising, match, placedBoxes, readingBoxes, row, scoreBoxes, total, type KeyBox, type ReadBox } from '../../scripts/form-test/score.ts'

const key = (id: string, x: number, y: number, w = 0.2, h = 0.03, kind: KeyBox['kind'] = 'text', page = 1): KeyBox => ({ id, page, box: { x, y, w, h }, kind, label: id })
const read = (x: number, y: number, w = 0.2, h = 0.03, kind: ReadBox['kind'] = 'text', page = 1): ReadBox => ({ page, box: { x, y, w, h }, kind, label: '' })

describe('overlap of boxes (IoU)', () => {
  it('is 1 for the same box and 0 for boxes apart or only touching', () => {
    const a = { x: 0.1, y: 0.1, w: 0.2, h: 0.1 }
    expect(iou(a, a)).toBe(1)
    expect(iou(a, { x: 0.5, y: 0.5, w: 0.1, h: 0.1 })).toBe(0)
    expect(iou(a, { x: 0.3, y: 0.1, w: 0.2, h: 0.1 })).toBe(0)
  })
  it('is the shared area over the joined area', () => {
    const a = { x: 0, y: 0, w: 0.2, h: 0.1 }
    const b = { x: 0.1, y: 0, w: 0.2, h: 0.1 }
    expect(overlap(a, b)).toBeCloseTo(0.01)
    expect(iou(a, b)).toBeCloseTo(0.01 / 0.03)
    // A box inside another: its area over the bigger one's.
    expect(iou({ x: 0, y: 0, w: 0.4, h: 0.4 }, { x: 0.1, y: 0.1, w: 0.2, h: 0.2 })).toBeCloseTo(0.04 / 0.16)
  })
  it('does not divide by zero for empty boxes', () => {
    expect(iou({ x: 0, y: 0, w: 0, h: 0 }, { x: 0, y: 0, w: 0, h: 0 })).toBe(0)
    expect(area({ x: 0, y: 0, w: -1, h: 2 })).toBe(0)
  })
  it('keeps a drafted box inside the page', () => {
    expect(tidy({ x: 0.9, y: -0.1, w: 0.5, h: 0.2 })).toEqual({ x: 0.9, y: 0, w: 0.1, h: 0.2 })
  })
})

describe('matching a reading to the key', () => {
  it('pairs each key box with its closest reading box, once', () => {
    const keys = [key('a', 0.1, 0.1), key('b', 0.1, 0.2)]
    const reads = [read(0.1, 0.2), read(0.1, 0.1), read(0.1, 0.101)]
    const pairs = match(keys, reads)
    expect(pairs).toHaveLength(2)
    expect(pairs.find((p) => p.key === 0)?.read).toBe(1)
    expect(pairs.find((p) => p.key === 1)?.read).toBe(0)
  })
  it('never matches across pages', () => {
    expect(match([key('a', 0.1, 0.1)], [read(0.1, 0.1, 0.2, 0.03, 'text', 2)])).toHaveLength(0)
  })
  it('counts a reading box that only half overlaps as found but not placed', () => {
    // IoU = 1/3: found (touching enough), not placed (needs 0.5).
    const s = scoreBoxes([key('a', 0.1, 0.1, 0.2, 0.03)], [read(0.2, 0.1, 0.2, 0.03)])
    expect(s.found).toBe(1)
    expect(s.placed).toBe(0)
    // A reading box far away is neither found nor placed: it is an extra.
    const far = scoreBoxes([key('a', 0.1, 0.1)], [read(0.6, 0.6)])
    expect(far.found).toBe(0)
    expect(far.extras).toBe(1)
  })
  it('finds the longest run in the right order', () => {
    expect(longestRising([0, 1, 2, 3])).toBe(4)
    expect(longestRising([3, 2, 1, 0])).toBe(1)
    expect(longestRising([0, 2, 1, 3])).toBe(3)
    expect(longestRising([])).toBe(0)
  })
})

describe('scoring', () => {
  const keys = [key('name', 0.1, 0.1), key('date', 0.1, 0.2, 0.2, 0.03, 'date'), key('tick', 0.1, 0.3, 0.02, 0.02, 'tick'), key('cells', 0.1, 0.4, 0.4, 0.03, 'cells')]

  it('a perfect reading scores 100% everywhere with no extras', () => {
    const reads = keys.map((k) => ({ page: k.page, box: k.box, kind: k.kind, label: '' }) as ReadBox)
    const s = scoreBoxes(keys, reads)
    expect([s.found, s.placed, s.kindRight, s.orderRight, s.extras]).toEqual([4, 4, 4, 4, 0])
    expect(s.rates).toEqual({ found: 1, placed: 1, kind: 1, order: 1 })
  })
  it('says what was wrong: a missed box, a wrong kind, a wrong order, an invented box', () => {
    const reads = [
      read(0.1, 0.2, 0.2, 0.03, 'text'), // the date, called text (wrong kind), listed first (wrong order)
      read(0.1, 0.1, 0.2, 0.03, 'text'), // the name
      read(0.1, 0.4, 0.4, 0.03, 'number'), // letter cells called a number: allowed
      read(0.7, 0.7), // matches nothing
    ]
    const s = scoreBoxes(keys, reads)
    expect(s.found).toBe(3) // the tick was missed
    expect(s.placed).toBe(3)
    expect(s.kindRight).toBe(2)
    expect(s.orderRight).toBe(2) // name, cells in order; the date is out of place
    expect(s.extras).toBe(1)
  })
  it('handles an empty key (a scan still to draw by hand) without dividing by zero', () => {
    const s = scoreBoxes([], [read(0.1, 0.1), read(0.2, 0.2)])
    expect(s.keyCount).toBe(0)
    expect(s.found).toBe(0)
    expect(s.rates).toEqual({ found: null, placed: null, kind: null, order: null })
    expect(row('01-scan', s)).toContain('no key yet')
    expect(() => scoreBoxes([], [])).not.toThrow()
  })
  it('adds up a total over forms, leaving forms with no key out of the key side', () => {
    const a = scoreBoxes(keys, keys.map((k) => ({ page: 1, box: k.box, kind: k.kind, label: '' }) as ReadBox))
    const empty = scoreBoxes([], [read(0.1, 0.1)])
    const t = total([a, empty])
    expect(t.keyCount).toBe(4)
    expect(t.found).toBe(4)
    expect(t.extras).toBe(0)
    expect(total([empty]).rates.found).toBeNull()
  })
  it('puts a draft key in reading order: page, then top to bottom, then left to right', () => {
    const sorted = inReadingOrder([key('c', 0.5, 0.2), key('b', 0.1, 0.2), key('a', 0.1, 0.1), key('z', 0.1, 0.05, 0.2, 0.03, 'text', 2)])
    expect(sorted.map((k) => k.id)).toEqual(['a', 'b', 'c', 'z'])
  })
})

describe('the reader’s boxes', () => {
  const raw = {
    sections: [
      {
        title: 'One',
        fields: [
          { label: 'Name', kind: 'name', who_fills: 'customer', page: 1, box: { x: 0.1, y: 0.1, w: 0.3, h: 0.02 }, option_boxes: [] },
          { label: 'Gender', kind: 'choice', who_fills: 'customer', page: 1, box: { x: 0.1, y: 0.2, w: 0.5, h: 0.02 }, option_boxes: [{ option: 'Male', x: 0.1, y: 0.2, w: 0.02, h: 0.02 }, { option: 'Female', x: 0.3, y: 0.2, w: 0.02, h: 0.02 }] },
          { label: 'Account officer', kind: 'text', who_fills: 'bank_only', page: 2, box: { x: 0.1, y: 0.5, w: 0.3, h: 0.02 }, option_boxes: [] },
          { label: 'Not found', kind: 'text', who_fills: 'customer', page: 1, box: null, option_boxes: [] },
        ],
      },
    ],
  }
  it('lists a box for each field, a box for each tick square, and none for a field with no place', () => {
    const boxes = readingBoxes(raw)
    expect(boxes.map((b) => [b.label, b.kind, b.page])).toEqual([
      ['Name', 'text', 1],
      ['Gender: Male', 'tick', 1],
      ['Gender: Female', 'tick', 1],
      ['Account officer', 'office', 2],
    ])
  })
  it('names the kind the way the key does', () => {
    expect(kindOfField({ kind: 'money' })).toBe('number')
    expect(kindOfField({ kind: 'stamp' })).toBe('signature')
    expect(kindOfField({ kind: 'date', who_fills: 'bank_only' })).toBe('office')
    expect(kindOfField({ kind: 'longtext' })).toBe('text')
  })
  it('copes with a missing or empty reading', () => {
    expect(readingBoxes(null)).toEqual([])
    expect(readingBoxes({})).toEqual([])
    expect(placedBoxes(null)).toEqual([])
  })
  it('lists the boxes as Assisa placed them on the page', () => {
    const reading = { form: { fields: [{ label: 'Name', kind: 'text', place: { page: 1, box: { x: 0.1, y: 0.1, w: 0.3, h: 0.02 } } }, { label: 'Type', kind: 'choice', place: { page: 1, box: { x: 0, y: 0, w: 1, h: 1 }, ticks: { Savings: { x: 0.1, y: 0.2, w: 0.02, h: 0.02 } } } }, { label: 'No place', kind: 'text' }] } }
    expect(placedBoxes(reading).map((b) => [b.label, b.kind])).toEqual([['Name', 'text'], ['Type: Savings', 'tick']])
  })
})

describe('drafting a key from a typed page', () => {
  it('turns a line, a tick square and a row of letter cells into boxes, labelled by the words beside them', () => {
    const cells = Array.from({ length: 8 }, (_, i) => ({ x: 200 + i * 18, y: 300, w: 18, h: 18, filled: false, stroked: true, dark: false }))
    const out = draftPage(
      { w: 600, h: 800 },
      {
        rects: [{ x: 100, y: 100, w: 14, h: 14, filled: false, stroked: true, dark: false }, ...cells],
        hlines: [{ x0: 200, x1: 500, y: 200 }],
        vlines: [],
        runs: [],
        words: [
          { text: 'MALE', x: 120, y: 102, w: 40, h: 10 },
          { text: 'SURNAME', x: 100, y: 304, w: 60, h: 10 },
          { text: 'Address', x: 100, y: 190, w: 60, h: 10 },
        ],
      },
      1,
    )
    expect(out.map((b) => b.kind)).toEqual(['tick', 'text', 'cells'])
    expect(out[1].label).toBe('Address')
    expect(out[2].label).toBe('SURNAME')
    expect(out[2].box.w).toBeCloseTo((8 * 18) / 600, 3)
    expect(out.every((b) => b.box.x >= 0 && b.box.x + b.box.w <= 1)).toBe(true)
  })
})

describe('the spending guard on the paid reading', () => {
  const start = (over: Partial<Start> = {}): Start => ({ spend: true, mock: false, max: 2, budget: DEFAULT_BUDGET, spent: 0, chosen: 1, ...over })

  it('refuses a real reading without --spend', () => {
    const d = mayStart(start({ spend: false }))
    expect(d.ok).toBe(false)
    expect(d.ok === false && d.reason).toMatch(/--spend/)
  })
  it('refuses without --max, or with a --max that is not a whole number of 1 or more', () => {
    for (const max of [undefined, 0, -1, 1.5, NaN]) expect(mayStart(start({ max })).ok).toBe(false)
  })
  it('refuses more forms than --max, and no forms at all', () => {
    expect(mayStart(start({ chosen: 3, max: 2 })).ok).toBe(false)
    expect(mayStart(start({ chosen: 0 })).ok).toBe(false)
  })
  it('lets a run go ahead with --spend, --max and room in the budget', () => {
    expect(mayStart(start()).ok).toBe(true)
  })
  it('refuses once the running total leaves no room for one more reading', () => {
    expect(mayStart(start({ spent: DEFAULT_BUDGET })).ok).toBe(false)
    expect(mayStart(start({ spent: DEFAULT_BUDGET - WORST_CASE_READING + 0.01 })).ok).toBe(false)
    expect(mayStart(start({ spent: DEFAULT_BUDGET - WORST_CASE_READING })).ok).toBe(true)
    expect(mayRead(1.4, 1.5).ok).toBe(false)
  })
  it('respects a smaller --budget, and refuses a nonsense one', () => {
    expect(mayStart(start({ budget: 0.1 })).ok).toBe(false)
    expect(mayStart(start({ budget: 0 })).ok).toBe(false)
    expect(mayStart(start({ budget: NaN })).ok).toBe(false)
  })
  it('a practice run (--mock) needs --max but never --spend or budget', () => {
    expect(mayStart(start({ mock: true, spend: false, spent: 99 })).ok).toBe(true)
    expect(mayStart(start({ mock: true, spend: false, max: undefined })).ok).toBe(false)
  })
  it('keeps a running total across runs, and counts an unknown cost as a flat charge, never as free', () => {
    let ledger = emptyLedger()
    ledger = charged(ledger, '11', 0.0123, '2026-12-03T10:00:00Z')
    ledger = charged(ledger, '13', undefined, '2026-12-03T10:01:00Z')
    expect(ledger.total).toBeCloseTo(0.0123 + UNKNOWN_COST)
    expect(ledger.readings).toHaveLength(2)
    expect(chargeFor(undefined)).toBe(UNKNOWN_COST)
    expect(chargeFor(0)).toBe(0)
    // The old ledger is not changed.
    const before = emptyLedger()
    charged(before, '11', 1, 'now')
    expect(before.total).toBe(0)
  })
})
