// The free tools that measure how well the paid form reader finds the boxes on a real blank form
// (scripts/form-test): the overlap maths, how readings are matched to an answer key, the scores, and
// the guard that stops the one paid step from spending without being asked or past its budget.
import { describe, expect, it } from 'vitest'
import { area, iou, overlap, tidy } from '../../scripts/form-test/geometry.ts'
import { charged, chargeFor, DEFAULT_BUDGET, emptyLedger, mayRead, mayStart, UNKNOWN_COST, WORST_CASE_READING, type Start } from '../../scripts/form-test/budget.ts'
import { draftPage } from '../../scripts/form-test/draft.ts'
import { capsOf, inReadingOrder, kindOfField, labelMatch, longestRising, match, neverFill, placedBoxes, readingBoxes, row, scoreBoxes, tableCells, total, totalCaps, type KeyBox, type ReadBox } from '../../scripts/form-test/score.ts'
import { pagesFrom, replace } from '../../scripts/form-test/replace.ts'

const key = (id: string, x: number, y: number, w = 0.2, h = 0.03, kind: KeyBox['kind'] = 'text', page = 1): KeyBox => ({ id, page, box: { x, y, w, h }, kind, label: id })
const read = (x: number, y: number, w = 0.2, h = 0.03, kind: ReadBox['kind'] = 'text', page = 1, label = ''): ReadBox => ({ page, box: { x, y, w, h }, kind, label })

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
    expect(s.rates).toEqual({ found: 1, placed: 1, wrongBox: 0, kind: 1, order: 1 })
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
    expect(s.rates).toEqual({ found: null, placed: null, wrongBox: null, kind: null, order: null })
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

describe('the label has to match too', () => {
  it('matches the same words loosely, and not different ones', () => {
    expect(labelMatch('Date of birth', '3. Date of Birth:')).toBe(true)
    expect(labelMatch('Account name (surname, middle name, first name)', 'Account name')).toBe(true)
    expect(labelMatch('Residential addresses', 'residential address')).toBe(true)
    expect(labelMatch('Surname', 'First name')).toBe(false)
    expect(labelMatch('Phone number', 'Date of birth')).toBe(false)
  })
  it('says no when the numbers differ, and yes when either label is empty', () => {
    expect(labelMatch('Child 1: school fees', 'Child 2: school fees')).toBe(false)
    expect(labelMatch('Child 2: school fees', 'Child 2 school fees')).toBe(true)
    expect(labelMatch('Surname', '')).toBe(true)
    expect(labelMatch('', 'Surname')).toBe(true)
  })
  it('judges a tick box by its option, not its question', () => {
    expect(labelMatch('Gender: Male', 'Sex: Male', true)).toBe(true)
    expect(labelMatch('Gender: Male', 'Gender: Female', true)).toBe(false)
    // A short option like Yes or No needs the question to agree too.
    expect(labelMatch('Smoker: Yes', 'Smoker: Yes', true)).toBe(true)
    expect(labelMatch('Smoker: Yes', 'Drinker: Yes', true)).toBe(false)
  })
  it('counts a box in the right place with the wrong label as a wrong box, not as placed', () => {
    const keys = [{ ...key('a', 0.1, 0.1), label: 'Surname' }]
    const wrong = scoreBoxes(keys, [read(0.1, 0.1, 0.2, 0.03, 'text', 1, 'Phone number')])
    expect([wrong.found, wrong.placed, wrong.wrongBox]).toEqual([1, 0, 1])
    const right = scoreBoxes(keys, [read(0.1, 0.1, 0.2, 0.03, 'text', 1, 'Surname')])
    expect([right.found, right.placed, right.wrongBox]).toEqual([1, 1, 0])
  })
  it('lets the right label take a box when two boxes overlap the same key box', () => {
    const keys = [{ ...key('a', 0.1, 0.1), label: 'Surname' }]
    const reads = [read(0.1, 0.1, 0.2, 0.03, 'text', 1, 'Phone number'), read(0.105, 0.1, 0.2, 0.03, 'text', 1, 'Surname')]
    const s = scoreBoxes(keys, reads)
    expect([s.placed, s.wrongBox, s.extras]).toEqual([1, 0, 1])
  })
})

describe('boxes Assisa never fills', () => {
  const keys = [
    { ...key('name', 0.1, 0.1), label: 'Surname' },
    { ...key('sign', 0.1, 0.3, 0.3, 0.05, 'signature'), label: 'Customer signature' },
    { ...key('bank', 0.1, 0.5, 0.3, 0.05, 'office'), label: 'For official use' },
    { ...key('bvn', 0.1, 0.7, 0.3, 0.03, 'cells'), label: 'Bank Verification Number (BVN)' },
  ]
  it('knows them by kind and by a BVN or NIN label', () => {
    expect(keys.map(neverFill)).toEqual([false, true, true, true])
    expect(neverFill({ kind: 'text', label: 'National Identification Number (NIN)' })).toBe(true)
    expect(neverFill({ kind: 'text', label: 'ID type: National ID' })).toBe(false)
    expect(neverFill({ kind: 'photo', label: 'Passport photograph' })).toBe(true)
  })
  it('does not count them as misses when the reading leaves them out', () => {
    const s = scoreBoxes(keys, [read(0.1, 0.1, 0.2, 0.03, 'text', 1, 'Surname')])
    expect(s.keyCount).toBe(4)
    expect(s.fieldKeys).toBe(1)
    expect(s.rates.found).toBe(1)
    expect(s.never).toEqual({ keys: 3, asked: 0 })
  })
  it('says when the reading wrongly asks for one, but not when it only marks it as left alone', () => {
    const asked = scoreBoxes(keys, [read(0.1, 0.3, 0.3, 0.05, 'text', 1, 'Sign here'), read(0.1, 0.7, 0.3, 0.03, 'number', 1, 'BVN'), read(0.1, 0.5, 0.3, 0.05, 'text', 1, 'Notes')])
    expect(asked.never.asked).toBe(3)
    expect(asked.extras).toBe(0)
    const left = scoreBoxes(keys, [{ ...read(0.1, 0.3, 0.3, 0.05, 'signature', 1, 'Signature'), byRule: true }, { ...read(0.1, 0.7, 0.3, 0.03, 'number', 1, 'BVN'), byRule: true }])
    expect(left.never.asked).toBe(0)
  })
  it('raw boxes: a signature, a photo, the bank’s space or a secret field counts as left alone', () => {
    const raw = { sections: [{ fields: [
      { label: 'Signature', kind: 'signature', who_fills: 'customer', sensitive: 'signature', page: 1, box: { x: 0.1, y: 0.3, w: 0.3, h: 0.05 } },
      { label: 'BVN', kind: 'number', who_fills: 'customer', sensitive: 'national_id', page: 1, box: { x: 0.1, y: 0.7, w: 0.3, h: 0.03 } },
      { label: 'Surname', kind: 'name', who_fills: 'customer', sensitive: 'none', page: 1, box: { x: 0.1, y: 0.1, w: 0.2, h: 0.03 } },
    ] }] }
    expect(readingBoxes(raw).map((b) => b.byRule)).toEqual([true, true, false])
  })
})

describe('table cells', () => {
  const labelled = (label: string, y: number, extra: Partial<KeyBox> = {}): KeyBox => ({ ...key(label, 0.1, y), label, ...extra })
  it('finds the same label with only a number changing, at least twice', () => {
    const keys = [labelled('Child 1: school fees', 0.1), labelled('Child 2: school fees', 0.2), labelled('Surname', 0.3), labelled('Vehicle 1: model', 0.4)]
    expect(tableCells(keys)).toEqual([true, true, false, false])
  })
  it('does not take the form’s own question numbers for a table', () => {
    expect(tableCells([labelled('1 Hobbies', 0.1), labelled('2 Hobbies', 0.2)])).toEqual([false, false])
  })
  it('takes a box marked table: true by hand', () => {
    expect(tableCells([labelled('Surname', 0.1, { table: true }), labelled('Phone', 0.2)])).toEqual([true, false])
  })
  it('reports them in their own column, apart from the other boxes', () => {
    const keys = [labelled('Surname', 0.1), labelled('Child 1: name', 0.2), labelled('Child 2: name', 0.3)]
    const s = scoreBoxes(keys, [read(0.1, 0.1, 0.2, 0.03, 'text', 1, 'Surname'), read(0.1, 0.2, 0.2, 0.03, 'text', 1, 'Child 1 name')])
    expect([s.fieldKeys, s.found, s.placed]).toEqual([1, 1, 1])
    expect(s.table).toEqual({ keys: 2, found: 1, placed: 1, wrongBox: 0 })
    expect(s.extras).toBe(0)
  })
})

describe('the caps', () => {
  const made = (n: number, left: string[]) => ({ ok: true, form: { fields: [{ key: 'customerName', label: 'Full name', question: 'May I have your full name, please?' }, ...Array.from({ length: n }, (_, i) => ({ key: `k${i}`, label: `L${i}` }))] }, left: left.map((why) => ({ why })) })
  it('counts what the reading had before the 40-box and 30-question limits, and what each cut', () => {
    const c = capsOf(made(30, ['The form has more than 40 boxes: this one was left out.', 'The form has more than 40 boxes: this one was left out.', 'Assisa asks at most 30 questions: this one was left for the staff member.', 'Signed by hand on the printed form.']))
    expect(c).toEqual({ before: 33, cutBoxes: 2, cutAsked: 1 })
  })
  it('has nothing for a reading that failed, and adds up over forms', () => {
    expect(capsOf({ ok: false, problems: ['x'] })).toBeUndefined()
    expect(capsOf(null)).toBeUndefined()
    expect(totalCaps([{ before: 5, cutBoxes: 1, cutAsked: 0 }, undefined, { before: 3, cutBoxes: 0, cutAsked: 2 }])).toEqual({ before: 8, cutBoxes: 1, cutAsked: 2 })
  })
  it('prints them in the row', () => {
    const s = scoreBoxes([key('a', 0.1, 0.1)], [read(0.1, 0.1)])
    expect(row('x', s, { before: 45, cutBoxes: 3, cutAsked: 2 })).toContain('cut 3 (40) + 2 (30)')
  })
})

describe('re-placing a saved reading with the current code', () => {
  // A tiny page: the word "Employer" and a line after it. The reader's own guess for its box is far off.
  const layout = (lineY: number) => ({ words: [{ text: 'Employer', box: { x: 0.1, y: 0.1, w: 0.1, h: 0.02 } }], spots: [{ kind: 'line', box: { x: 0.25, y: lineY, w: 0.4, h: 0.02 } }] })
  const raw = {
    form_name: 'Tiny form',
    readable: true,
    sections: [{ title: 'Details', fields: [{ label: 'Employer', printed_text: 'Employer', kind: 'text', who_fills: 'customer', sensitive: 'none', required: true, options: [], question: 'Where do you work?', simpler: 'Where do you work?', page: 1, box: { x: 0.6, y: 0.8, w: 0.2, h: 0.03 }, option_boxes: [] }] }],
  }
  const file = (lineY: number) => ({ w: 800, h: 1000, bytes: 1000, layout: layout(lineY) })
  const employer = (r: ReturnType<typeof replace>) => (r.ok ? r.form.fields.find((f) => f.label === 'Employer') : undefined)

  it('puts each box on its printed spot from the saved reading and the prepared layout', () => {
    const r = replace(raw, 'tiny', [file(0.1)])
    expect(r.ok).toBe(true)
    const box = employer(r)?.place?.box
    expect(box).toBeDefined()
    expect(Math.abs(box!.x - 0.25)).toBeLessThan(0.02)
    expect(Math.abs(box!.y - 0.1)).toBeLessThan(0.03)
  })
  it('moves the box when the layout changes, with no new reading, and the score follows', () => {
    const keyAt = (y: number): KeyBox => ({ id: 'k', page: 1, box: { x: 0.25, y, w: 0.4, h: 0.02 }, kind: 'text', label: 'Employer' })
    const top = placedBoxes({ form: (replace(raw, 'tiny', [file(0.1)]) as { form: unknown }).form })
    const lower = placedBoxes({ form: (replace(raw, 'tiny', [file(0.14)]) as { form: unknown }).form })
    expect(scoreBoxes([keyAt(0.1)], top).placed).toBe(1)
    expect(scoreBoxes([keyAt(0.1)], lower).placed).toBe(0)
  })
  it('gives no place when there are no prepared pages (a Word file, or a page too big to keep)', () => {
    expect(pagesFrom([])).toEqual([])
    expect(pagesFrom([{ w: 800, h: 1000, bytes: 99_999_999, layout: layout(0.1) }])).toEqual([])
    expect(pagesFrom([{ bytes: 10 }])).toEqual([])
    const r = replace(raw, 'tiny', [])
    expect(placedBoxes({ form: r.ok ? r.form : undefined })).toEqual([])
  })
  it('never calls the reader: the same raw reading and pages always give the same form', () => {
    expect(JSON.stringify(replace(raw, 'tiny', [file(0.1)]))).toBe(JSON.stringify(replace(raw, 'tiny', [file(0.1)])))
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
