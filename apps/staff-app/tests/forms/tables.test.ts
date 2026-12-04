// Tables on an uploaded form ("Item 1, Qty 1 ... Item 5, Qty 5") are asked one row at a time, and a box that
// depends on an earlier answer ("Others (Specify)") reaches the form screen as a condition. All synthetic.
import { describe, expect, it } from 'vitest'
import { applyEdit, normalise, MAX_ASKED, type RawField, type RawForm } from '../../src/features/forms/normalise'
import { notNeeded, registerForms } from '../../src/data/forms'
import { formFirstDefinition } from '../../src/features/guest/formFirstForm'
import { confirmedFromScreen } from '../../src/features/guest/formFirstEnd'
import { completeCurrentAct, createInitialChoreographyState, markCurrentActWriting, submitCustomerInput } from '../../../form-first/src/lib/choreography'
import { fromHandedForm } from '../../../form-first/src/lib/handedForm'
import type { ChoreographyState } from '../../../form-first/src/types/form'
import type { AssistedRequest, FieldDef, FieldValue, Workflow } from '../../src/types'

const f = (label: string, kind: RawField['kind'] = 'text', more: Partial<RawField> = {}): RawField => ({
  label, printed_text: label.toUpperCase(), kind, who_fills: 'customer', sensitive: 'none', required: false, options: [], question: '', simpler: '', ask_for: null, only_if: null, page: 0, box: null, option_boxes: [], ...more,
})
const form = (fields: RawField[]): RawForm => ({
  form_name: 'Order form', institution: null, summary: 'A test.', readable: true, problems: [], identity_needed: false, identity_reason: null,
  sections: [{ title: 'Order', fields }],
})
const read = (fields: RawField[]) => {
  const r = normalise(form(fields), 'f')
  if (!r.ok) throw new Error(r.problems.join())
  return r
}
const row = (n: number) => [f(`Item ${n}`), f(`Qty ${n}`, 'number'), f(`Price ${n}`, 'number'), f(`Sub total ${n}`, 'number')]
const rows = (count: number) => Array.from({ length: count }, (_, i) => row(i + 1)).flat()
const blank = (workflowId: string): AssistedRequest => ({
  id: 'AR-1', workflowId, branch: 'Demo', staffName: 'Guest demo', createdAt: 1_000, status: 'draft', phase: 'greet', asking: null, chat: [], notice: null,
  identity: { state: 'not-checked' }, narrative: '', quarantined: 0, values: {}, version: 0, confirmedVersion: null, handoff: 'print', channel: 'kiosk', idempotencyKey: 'k', audit: [],
})
const byLabel = (fields: FieldDef[], label: string) => fields.find((d) => d.label === label)!

describe('finding a table from its labels', () => {
  it('asks row 1 as usual, and each row after it only when the first box of the row before was filled in', () => {
    const { form: made } = read(rows(3))
    expect(byLabel(made.fields, 'Item 1').when).toBeUndefined()
    expect(byLabel(made.fields, 'Qty 1').when).toBeUndefined()
    expect(byLabel(made.fields, 'Item 2').when).toEqual({ key: byLabel(made.fields, 'Item 1').key, filled: true })
    expect(byLabel(made.fields, 'Item 3').when).toEqual({ key: byLabel(made.fields, 'Item 2').key, filled: true })
    // The rest of a row waits for its own first box: a "no" to "Any other item?" passes over the row.
    expect(byLabel(made.fields, 'Qty 2').when).toEqual({ key: byLabel(made.fields, 'Item 2').key, filled: true })
    expect(byLabel(made.fields, 'Sub total 3').when).toEqual({ key: byLabel(made.fields, 'Item 3').key, filled: true })
  })

  it('asks "Any other item?" with the row’s own word, in English and in Pidgin, with no paid write left to do', () => {
    const { form: made } = read(rows(3))
    const second = byLabel(made.fields, 'Item 2')
    expect(second.question).toBe('Any other item? If so, what is it?')
    expect(second.simpler).toBe('Is there another item? You can say no.')
    expect(second.pcm).toEqual({ question: 'You get any other item? If you get, wetin be am?', simpler: 'Another item dey? You fit talk say no.' })
    // Row 1 is asked as any box is.
    expect(byLabel(made.fields, 'Item 1').question).not.toMatch(/Any other/)
  })

  it('uses the heading word of a row, asks "who" for a person, and a plain word when there is none', () => {
    const children = [f('Child 1: name'), f('Child 2: name'), f('Child 3: name')]
    const second = byLabel(read(children).form.fields, 'Child 2: name')
    expect(second.question).toBe('Any other child? If so, who?')
    expect(second.pcm?.question).toBe('You get any other child? If you get, who be am?')
    expect(second.another).toEqual({ head: 'child', person: true })
    const kin = [f('Next of kin 1'), f('Next of kin 2'), f('Next of kin 3')]
    expect(byLabel(read(kin).form.fields, 'Next of kin 2').question).toBe('Any other next of kin? If so, who?')
    const things = byLabel(read(rows(3)).form.fields, 'Item 2')
    expect(things.another).toEqual({ head: 'item', person: false })
    const bare = [f('Name 1'), f('Name 2'), f('Name 3')]
    expect(byLabel(read(bare).form.fields, 'Name 2').question).toBe('Any other entry? If so, what is it?')
  })

  it('puts the boxes row by row when the reading lists them column by column', () => {
    const byColumn = [1, 2, 3].map((n) => f(`Item ${n}`)).concat([1, 2, 3].map((n) => f(`Qty ${n}`, 'number')))
    expect(read(byColumn).form.fields.map((d) => d.label).slice(1)).toEqual(['Item 1', 'Qty 1', 'Item 2', 'Qty 2', 'Item 3', 'Qty 3'])
  })

  it('leaves rows past the fifth for the staff member', () => {
    const r = read(rows(7))
    expect(r.form.fields.filter((d) => /^Item /.test(d.label)).map((d) => d.label)).toEqual(['Item 1', 'Item 2', 'Item 3', 'Item 4', 'Item 5'])
    expect(r.left.map((l) => l.label)).toEqual(['Item 6', 'Qty 6', 'Price 6', 'Sub total 6', 'Item 7', 'Qty 7', 'Price 7', 'Sub total 7'])
    expect(r.left[0].why).toMatch(/at most 5 rows/)
  })

  it('is not a table when it is two lines of an address, a year, a gap or a question number', () => {
    const none = (fields: RawField[]) => read(fields).form.fields.every((d) => !d.when)
    expect(none([f('Address line 1'), f('Address line 2'), f('Address line 3')])).toBe(true)
    expect(none([f('Referee 1'), f('Referee 2')])).toBe(true)
    expect(none([f('Item 1'), f('Item 2'), f('Item 4')])).toBe(true)
    expect(none([f('Result 2019'), f('Result 2020'), f('Result 2021')])).toBe(true)
    expect(none([f('1. Employer'), f('2. Employer'), f('3. Employer')])).toBe(true)
    expect(none([f('Phone 1', 'phone'), f('Phone 2', 'phone'), f('Phone 3', 'phone')])).toBe(true)
  })

  it('never waits on an answer for a row that holds a required box', () => {
    const { form: made } = read([f('Item 1'), f('Item 2', 'text', { required: true }), f('Item 3')])
    expect(byLabel(made.fields, 'Item 2').when).toBeUndefined()
    expect(byLabel(made.fields, 'Item 3').when).toEqual({ key: byLabel(made.fields, 'Item 2').key, filled: true })
  })

  it('counts a table as one question per later row against the limit, so the end of the form is kept', () => {
    const others = ['Notes', 'Shipping', 'Discount', 'Tax', 'Payment method'].map((l) => f(l))
    const start = Array.from({ length: 10 }, (_, i) => f(`Detail ${String.fromCharCode(65 + i)}`))
    const r = read([...start, ...rows(5), ...others])
    expect(r.left.filter((l) => /at most \d+ questions/.test(l.why))).toEqual([])
    expect(r.form.fields.map((d) => d.label)).toEqual(expect.arrayContaining(['Notes', 'Shipping', 'Discount', 'Tax', 'Payment method']))
    // Still never more than the limit of questions asked at once: row 1, then one question for each later row.
    const asked = r.form.fields.filter((d) => !d.when?.filled || /^Item /.test(d.label))
    expect(asked.length).toBeLessThanOrEqual(MAX_ASKED)
  })

  it('takes a table’s later boxes with their first box when the limit cuts it', () => {
    const many = Array.from({ length: MAX_ASKED - 2 }, (_, i) => f(`Detail ${String.fromCharCode(65 + (i % 26))}${i}`))
    const r = read([...many, ...rows(3)])
    const labels = r.form.fields.map((d) => d.label)
    // No box is left waiting for a question that was cut.
    for (const d of r.form.fields) if (d.when) expect(r.form.fields.some((o) => o.key === d.when!.key)).toBe(true)
    expect(labels.includes('Qty 3')).toBe(labels.includes('Item 3'))
  })
})

describe('what the staff side does with a condition', () => {
  const v = (value: string, skipped = false): FieldValue => ({ value, source: 'customer', at: 1, skipped }) as FieldValue
  const second = { key: 'itemTwo', label: 'Item 2', kind: 'text', route: 'ai', required: false, critical: false, when: { key: 'item', filled: true as const } } as const

  it('a row is not needed when the row before was left empty, skipped or never reached', () => {
    expect(notNeeded(second, { item: v('Rice') })).toBe(false)
    expect(notNeeded(second, { item: v('', true) })).toBe(true)
    expect(notNeeded(second, { item: v('  ') })).toBe(true)
    expect(notNeeded(second, {})).toBe(true)
  })
})

describe('a condition on the form screen', () => {
  // A debit card form read the way the UBA form is: "Others (Specify)" only if Others is ticked.
  const box = (x: number, y: number) => ({ x, y, w: 0.02, h: 0.02 })
  const card = (): Workflow => {
    const r = normalise(
      form([
        f('Card type', 'choice', { options: ['Visa', 'MasterCard', 'Others'], required: true, page: 1, box: box(0.1, 0.1), option_boxes: [{ option: 'Visa', ...box(0.1, 0.2) }, { option: 'MasterCard', ...box(0.3, 0.2) }, { option: 'Others', ...box(0.5, 0.2) }] }),
        f('Others (Specify)', 'text', { required: false, page: 1, box: box(0.6, 0.2), only_if: { box: 'Card type', answer: 'Others' } }),
        f('Occupation', 'text', { required: true, page: 1, box: box(0.1, 0.4) }),
      ]),
      'card',
      [{ w: 1000, h: 1400 }],
    )
    if (!r.ok) throw new Error(r.problems.join())
    return r.form
  }

  it('reaches the step, and the screen passes over it unless Others is ticked', () => {
    const wf = card()
    const screen = formFirstDefinition(wf, [{ kind: 'svg', svg: '' }])
    const key = wf.fields.find((d) => d.label === 'Card type')!.key
    const step = screen.steps.find((s) => s.id.startsWith('others'))!
    expect(step.askWhen).toEqual({ fieldId: key, is: 'Others' })
    expect(screen.steps.find((s) => s.id.startsWith('occupation'))!.askWhen).toBeUndefined()

    const handed = fromHandedForm(JSON.parse(JSON.stringify(screen)))!
    const say = (state: ChoreographyState, words: string) => {
      let s = submitCustomerInput(state, handed, words)
      for (let guard = 0; s.phase === 'performing' && guard < 20; guard++) s = completeCurrentAct(markCurrentActWriting(s, handed), handed)
      return s
    }
    const mastercard = say(createInitialChoreographyState(handed), 'MasterCard')
    expect(handed.steps[mastercard.stepIndex].id).toMatch(/^occupation/)
    const others = say(createInitialChoreographyState(handed), 'Others')
    expect(handed.steps[others.stepIndex].id).toMatch(/^others/)
  })

  it('the staff side shows a box that was not needed empty, never as skipped by the customer', () => {
    const wf = card()
    const key = wf.fields.find((d) => d.label === 'Card type')!.key
    const other = wf.fields.find((d) => d.label === 'Others (Specify)')!
    const result = { values: { [`${key}:MasterCard`]: true, occupation: 'Pharmacist' }, correctedFieldIds: [], forStaffFieldIds: [], confirmedAt: new Date().toISOString() }
    registerForms([wf])
    const request = confirmedFromScreen(blank(wf.id), wf, result)
    expect(request.values[other.key]).toBeUndefined()
    expect(request.values[key]?.value).toBe('MasterCard')
  })
})

describe('removing a box that others waited for (more)', () => {
  it('the boxes that waited for it wait for what it waited for', () => {
    const { form: made } = read(rows(3))
    const edited = applyEdit(made, { key: byLabel(made.fields, 'Item 2').key, remove: true })
    if (!edited.ok) throw new Error(edited.error)
    const item1 = byLabel(made.fields, 'Item 1').key
    expect(byLabel(edited.form.fields, 'Item 3').when).toEqual({ key: item1, filled: true })
    expect(byLabel(edited.form.fields, 'Qty 2').when).toEqual({ key: item1, filled: true })
  })
})

describe('matching an "only if" answer to the box it waits for', () => {
  const box = (...options: string[]) => f('Card type', 'choice', { options, required: true })
  const after = (controller: RawField, answer: string) => {
    const r = read([controller, f('Details', 'text', { only_if: { box: 'Card type', answer } })])
    return byLabel(r.form.fields, 'Details').when
  }

  it('finds the option whatever its case, plural or trailing words', () => {
    const key = 'cardType'
    expect(after(box('Visa', 'MasterCard', 'Others'), 'Others (Specify)')).toEqual({ key, is: 'Others' })
    expect(after(box('Visa', 'MasterCard', 'Other'), 'others')).toEqual({ key, is: 'Other' })
    expect(after(box('Visa', 'MasterCard', 'Others'), 'OTHER.')).toEqual({ key, is: 'Others' })
    expect(after(box('Yes', 'No'), 'yes')).toEqual({ key, is: 'Yes' })
  })

  it('asks the box always when no option can match, rather than keeping a condition that never holds', () => {
    expect(after(box('Visa', 'MasterCard'), 'Gold')).toBeUndefined()
  })
})

describe('removing a box that others waited for', () => {
  it('asks the boxes that waited for it always, rather than waiting for nothing', () => {
    const { form: made } = read(rows(3))
    const first = byLabel(made.fields, 'Item 1')
    const edited = applyEdit(made, { key: first.key, remove: true })
    if (!edited.ok) throw new Error(edited.error)
    expect(byLabel(edited.form.fields, 'Item 2').when).toBeUndefined()
    expect(byLabel(edited.form.fields, 'Item 3').when).toEqual({ key: byLabel(made.fields, 'Item 2').key, filled: true })
  })
})

describe('"Any other item?" on the form screen', () => {
  it('flags the first box of each later row, offers "No" as its one tap, and a "no" there ends the table', () => {
    const r = normalise(form([...rows(3), f('Notes', 'longtext')]), 'orders')
    if (!r.ok) throw new Error(r.problems.join())
    const screen = formFirstDefinition(r.form)
    const byId = (id: string) => screen.steps.find((s) => s.id === `${id}-step`)!
    const first = r.form.fields.find((d) => d.label === 'Item 1')!.key
    const second = r.form.fields.find((d) => d.label === 'Item 2')!.key
    expect(byId(first).another).toBeUndefined()
    expect(byId(second).another).toEqual({ askEn: 'What is the item?', askPcm: 'Wetin be the item?' })
    expect(byId(second)).toMatchObject({ suggestionEn: 'No', suggestionPidgin: 'No' })
    // Qty 2 waits for the box before it, but is not itself "Any other item?".
    const qtyTwo = r.form.fields.find((d) => d.label === 'Qty 2')!.key
    expect(byId(qtyTwo).another).toBeUndefined()
    expect(byId(qtyTwo).askWhen).toEqual({ fieldId: second, filled: true })

    const handed = fromHandedForm(JSON.parse(JSON.stringify(screen)))!
    const say = (state: ChoreographyState, words: string) => {
      let s = submitCustomerInput(state, handed, words)
      for (let guard = 0; s.phase === 'performing' && guard < 20; guard++) s = completeCurrentAct(markCurrentActWriting(s, handed), handed)
      return s
    }
    let state = createInitialChoreographyState(handed)
    for (const said of ['Rice', 'skip', 'skip', 'skip']) state = say(state, said)
    expect(handed.steps[state.stepIndex].id).toBe(`${second}-step`)
    // Tapping the one offered answer gives one row, not three.
    state = say(state, byId(second).suggestionEn)
    expect(handed.steps[state.stepIndex].id).toMatch(/^notes/)
  })
})
