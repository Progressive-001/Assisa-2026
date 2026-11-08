// A real bank form, filled in by talking: tick questions marked only on their squares (and
// "Others (Specify)" written in its space), answers one character to a box, a detail written again
// where the form asks for it again, and questions skipped when an earlier answer rules them out.
// All synthetic; nothing paid is called.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { anchor, type Found, type Layout, type Spot, type Word } from '../../src/features/forms/layout'
import { normalise, type RawField, type RawForm } from '../../src/features/forms/normalise'
import { notNeeded, registerForms } from '../../src/data/forms'
import { formTitle, inSentence, respond } from '../../src/features/assistant/agent'
import { readForm } from '../../server/formReader'
import type { AssistedRequest, Box, FieldValue, Workflow } from '../../src/types'

const box = (x: number, y: number, w: number, h: number): Box => ({ x, y, w, h })
const word = (text: string, b: Box): Word => ({ text, box: b })
const spot = (kind: Spot['kind'], b: Box, cells?: number): Spot => ({ kind, box: b, ...(cells ? { cells: Array.from({ length: cells }, (_, i) => box(b.x + (i * b.w) / cells, b.y, b.w / cells, b.h)) } : {}) })
const found = (label: string, kind: string, more: Partial<Found> = {}): Found => ({ label, printed_text: label, kind, options: [], page: 1, box: null, option_boxes: [], ...more })

describe('tick questions on the page', () => {
  const cardRow: Layout = {
    words: [word('Visa Classic', box(0.05, 0.2, 0.08, 0.01)), word('Verve', box(0.3, 0.2, 0.04, 0.01)), word('Others (Specify)', box(0.4, 0.2, 0.1, 0.01))],
    spots: [spot('tick', box(0.135, 0.198, 0.012, 0.012)), spot('tick', box(0.345, 0.198, 0.012, 0.012)), spot('box', box(0.51, 0.195, 0.15, 0.018))],
  }

  it('an option with a space to write in gets that space, and no tick anywhere else', () => {
    // The reading guessed a square for "Others" far away (where a stray tick once landed).
    const card = found('Card type', 'choice', { printed_text: 'Card type', options: ['Visa Classic', 'Verve', 'Others'], option_boxes: [{ option: 'Others', ...box(0.55, 0.26, 0.012, 0.012) }] })
    anchor([card], [{ layout: cardRow, ratio: 1.4 }])
    expect(card.option_boxes.map((b) => b.option)).toEqual(['Visa Classic', 'Verve'])
    expect(card.write_ins).toEqual([{ option: 'Others', ...box(0.51, 0.195, 0.15, 0.018) }])
  })
})

describe('a detail written again where the form asks for it again', () => {
  const pages = (): { layout: Layout; ratio: number }[] => [
    { layout: { words: [word('Account Name', box(0.55, 0.26, 0.1, 0.01)), word('Date', box(0.35, 0.75, 0.03, 0.01)), word('Date', box(0.35, 0.85, 0.03, 0.01))], spots: [spot('comb', box(0.55, 0.28, 0.38, 0.03), 15), spot('comb', box(0.3, 0.77, 0.18, 0.013), 8), spot('comb', box(0.3, 0.87, 0.18, 0.013), 8)] }, ratio: 1.4 },
    // Page 2: "……………… (ACCOUNT NAME)" and "DATE: ……" at the end of the terms.
    { layout: { words: [word('(ACCOUNT NAME )', box(0.83, 0.59, 0.1, 0.008)), word('DATE:', box(0.53, 0.72, 0.035, 0.008))], spots: [spot('line', box(0.53, 0.583, 0.29, 0.016)), spot('line', box(0.567, 0.712, 0.18, 0.016))] }, ratio: 1.4 },
  ]

  it('the name goes on the line labelled with its own label; a label two boxes share (“Date”) is left alone', () => {
    const name = found('Account name', 'name', { printed_text: 'Account Name' })
    const a = found('Signatory A date', 'date', { printed_text: 'Date' })
    const b = found('Signatory B date', 'date', { printed_text: 'Date' })
    anchor([name, a, b], pages())
    expect(name.copies).toEqual([{ page: 2, box: box(0.53, 0.583, 0.29, 0.016) }])
    expect(a.copies).toBeUndefined()
    expect(b.copies).toBeUndefined()
  })
})

const raw = (fields: Partial<RawField>[]): RawForm => ({
  form_name: 'Debit Card Application Form', institution: null, summary: 'A test.', readable: true, problems: [], identity_needed: false, identity_reason: null,
  sections: [{ title: 'Details', fields: fields.map((f) => ({ label: 'x', printed_text: '', kind: 'text', who_fills: 'customer', sensitive: 'none', required: true, options: [], question: '', simpler: '', ask_for: null, only_if: null, page: 1, box: null, option_boxes: [], ...f }) as RawField) }],
})

describe('reading the form', () => {
  it('a box needed only after a certain answer is linked to it; questions asked in the same words say which', () => {
    const r = normalise(
      raw([
        { label: 'US Dollar Domiciliary Account', kind: 'yes_no', question: 'Do you have a US dollar account?' },
        { label: 'Domiciliary account number', kind: 'account', question: 'What is the account number?', only_if: { box: 'US Dollar Domiciliary Account', answer: 'Yes' } },
        { label: 'Signatory one date', kind: 'date', question: 'What is the date?' },
        { label: 'Signatory two date', kind: 'date', question: 'What is the date?' },
        { label: 'Residential address', kind: 'longtext', question: 'Where do you live?' },
      ]),
      'f',
    )
    if (!r.ok) throw new Error(r.problems.join())
    const usd = r.form.fields.find((f) => f.label === 'US Dollar Domiciliary Account')!
    expect(r.form.fields.find((f) => f.kind === 'account')?.when).toEqual({ key: usd.key, is: 'Yes' })
    expect(r.form.fields.filter((f) => f.kind === 'date').map((f) => f.question)).toEqual(['What is the signatory one date?', 'What is the signatory two date?'])
    expect(r.form.fields.find((f) => f.label === 'Residential address')).toMatchObject({ kind: 'address', spoken: 'omit' })
  })

  it('“only if” a Yes: skipped after a No or a skip, asked otherwise', () => {
    const def = { key: 'usdAccount', label: 'Account', kind: 'account', route: 'ai', required: true, critical: false, when: { key: 'usd', is: 'Yes' } } as const
    const v = (value: string, skipped = false): FieldValue => ({ value, source: 'customer', at: 1, skipped })
    expect(notNeeded(def, { usd: v('No') })).toBe(true)
    expect(notNeeded(def, { usd: v('', true) })).toBe(true)
    expect(notNeeded(def, { usd: v('Yes') })).toBe(false)
    expect(notNeeded(def, {})).toBe(false)
  })
})

describe('in the conversation', () => {
  const cells = (n: number, per: number) => Array.from({ length: n }, (_, i) => box(0.1 + (i % per) * 0.02, 0.5 + Math.floor(i / per) * 0.02, 0.02, 0.02))
  const FORM: Workflow = {
    id: 'test-debit-card-v1',
    name: 'Debit Card Application Form',
    summary: 'A debit card.',
    identityRequired: false,
    identityReason: '',
    pages: [{ w: 1000, h: 1414 }],
    fields: [
      { key: 'customerName', label: 'Full name', kind: 'text', route: 'ai', required: true, critical: false },
      { key: 'cardType', label: 'Card type', kind: 'choice', options: ['Visa Classic', 'Verve', 'Others'], route: 'ai', required: true, critical: false, question: 'Which card type do you want?', place: { page: 1, box: box(0.05, 0.2, 0.6, 0.02), ticks: { 'Visa Classic': box(0.13, 0.2, 0.01, 0.01), Verve: box(0.34, 0.2, 0.01, 0.01) }, writeIn: { Others: box(0.51, 0.2, 0.15, 0.02) } } },
      { key: 'usd', label: 'US Dollar Domiciliary Account', kind: 'choice', options: ['Yes', 'No'], route: 'ai', required: true, critical: false, question: 'Do you have a US dollar domiciliary account?' },
      { key: 'usdAccount', label: 'Domiciliary account number', kind: 'account', route: 'ai', required: true, critical: false, question: 'What is the domiciliary account number?', when: { key: 'usd', is: 'Yes' } },
      { key: 'nameOnCard', label: 'Preferred name on card', kind: 'text', route: 'ai', required: true, critical: false, question: 'What name should be on the card?', place: { page: 1, box: box(0.1, 0.5, 0.3, 0.04), cells: cells(24, 15) } },
      { key: 'phone', label: 'Mobile number', kind: 'phone', route: 'ai', required: true, critical: false, question: 'What is your mobile number?', spoken: 'masked', shown: 'masked' },
    ],
  }
  registerForms([FORM])
  const v = (value: string): FieldValue => ({ value, source: 'customer', at: 1 })
  const request = (values: AssistedRequest['values'], key: string, more: Partial<NonNullable<AssistedRequest['asking']>> = {}): AssistedRequest =>
    ({
      id: 'AR-CARD', workflowId: FORM.id, branch: 'Yaba Branch', staffName: 'T. Bello', createdAt: 1, status: 'draft', phase: 'ask', asking: { key, mode: 'ask', ...more },
      chat: [], notice: null, identity: { state: 'not-checked' }, narrative: '', quarantined: 0, values, version: 0, confirmedVersion: null, handoff: 'sandbox', idempotencyKey: 'k', audit: [],
    }) as AssistedRequest

  it('“Others”: asks which, and keeps it with the option', () => {
    const chose = respond(request({ customerName: v('Ada Eze') }, 'cardType'), 'Others')
    expect(chose.say.at(-1)).toBe('Which card type would you like? Please tell me.')
    expect(chose.asking).toMatchObject({ key: 'cardType', detail: 'Others' })
    const which = respond(request({ customerName: v('Ada Eze'), cardType: v('Others') }, 'cardType', { detail: 'Others' }), 'American Express Gold')
    expect(which.values?.[0]).toMatchObject({ key: 'cardType', value: { value: 'Others: American Express Gold' } })
    expect(which.say.at(-1)).toBe('Do you have a US dollar domiciliary account?')
  })

  it('a No skips the account number that is only for a Yes', () => {
    const turn = respond(request({ customerName: v('Ada Eze'), cardType: v('Verve') }, 'usd'), 'No')
    expect(turn.say.at(-1)).toBe('What name should be on the card?')
  })

  it('too long for the boxes: asks for a shorter one', () => {
    const before = { customerName: v('Ada Eze'), cardType: v('Verve'), usd: v('No') }
    const long = respond(request(before, 'nameOnCard'), 'Emmanuel Oyerinde Oluwatosin')
    expect(long.say.join(' ')).toContain('there’s room for 24 letters and spaces. Could you give me a shorter version?')
    expect(long.values ?? []).toEqual([])
    const short = respond(request(before, 'nameOnCard', { tries: 1 }), 'Emmanuel Oyerinde')
    expect(short.values?.[0]).toMatchObject({ key: 'nameOnCard', value: { value: 'Emmanuel Oyerinde' } })
  })

  it('a phone number misheard by a digit is left out, and asked for again (not a BVN warning)', () => {
    const turn = respond(request({ customerName: v('Ada Eze'), cardType: v('Verve'), usd: v('No'), nameOnCard: v('Ada Eze') }, 'phone'), '09920445004')
    expect(turn.say).toEqual(['Sorry, that number didn’t sound like a Nigerian mobile number, so I left it out. Could you say it again slowly, or type it?'])
    expect(turn.customerText).toContain('[removed')
  })

  it('names keep their capitals in a sentence when they are titles or start like “US”', () => {
    expect(formTitle(FORM)).toBe('Debit Card Application Form')
    expect(inSentence('US Dollar Domiciliary Account')).toBe('US Dollar Domiciliary Account')
    expect(inSentence('Main account type')).toBe('main account type')
  })
})

describe('a reading cut off before its end', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('says so, instead of “couldn’t find the form’s questions”', async () => {
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ status: 'incomplete', incomplete_details: { reason: 'max_output_tokens' }, output: [] }), { status: 200 }))
    const read = await readForm({ key: 'test-key', model: 'test-model', mock: false, files: [], id: 'f' })
    expect(read).toMatchObject({ ok: false, status: 502, error: 'This form is long, and Assisa couldn’t finish reading it. Please try again.', detail: 'incomplete: max_output_tokens' })
  })
})

describe('what a real reading of the debit card form showed', () => {
  // The end of a terms page: a signature line, and the date line just under it.
  const terms: Layout = {
    words: [word('I,', box(0.531, 0.571, 0.006, 0.008)), word('(ACCOUNT NAME )', box(0.826, 0.591, 0.107, 0.008)), word('AUTHORISED SIGNATORY:', box(0.531, 0.7, 0.151, 0.008)), word('DATE:', box(0.531, 0.72, 0.037, 0.008))],
    // "I, …………" then "………… (ACCOUNT NAME)": two lines, the name starting on the first.
    spots: [spot('line', box(0.534, 0.563, 0.399, 0.016)), spot('line', box(0.531, 0.583, 0.292, 0.016)), spot('line', box(0.677, 0.692, 0.231, 0.016)), spot('line', box(0.567, 0.712, 0.178, 0.016))],
  }

  it('a signature guessed far down the page keeps its own line; the date gets the DATE line', () => {
    const sign = found('Authorised signatory', 'signature', { printed_text: 'AUTHORISED SIGNATORY', page: 2, box: box(0.28, 0.78, 0.42, 0.03) })
    const date = found('Date', 'date', { printed_text: 'DATE:', page: 2, box: box(0.28, 0.86, 0.18, 0.02) })
    anchor([sign, date], [{ layout: { words: [], spots: [] }, ratio: 1.414 }, { layout: terms, ratio: 1.414 }])
    expect(sign.box!.x).toBe(0.677)
    expect(date.box).toEqual(box(0.567, 0.712, 0.178, 0.016))
  })

  it('“Others (Specify)” keeps its space once tidied to “Others”; the name asked again is written again, from the line it starts on', () => {
    const page1: Layout = {
      words: [word('Verve', box(0.3, 0.2, 0.04, 0.01)), word('Others (Specify)', box(0.4, 0.2, 0.1, 0.01)), word('Account Name', box(0.55, 0.26, 0.1, 0.01))],
      spots: [spot('tick', box(0.345, 0.198, 0.012, 0.012)), spot('box', box(0.51, 0.195, 0.15, 0.018)), spot('comb', box(0.55, 0.28, 0.38, 0.03), 15)],
    }
    const r = normalise(
      raw([
        { label: 'Card type', printed_text: 'Card type', kind: 'choice', options: ['Verve', 'Others (Specify)'], question: 'Which card would you like?' },
        { label: 'Account name', printed_text: 'Account Name', kind: 'longtext', question: 'What is the account name?' },
        { label: 'Account name', printed_text: '(ACCOUNT NAME)', kind: 'longtext', page: 2, question: 'What is the account name?' },
      ]),
      'f',
      [{ w: 1000, h: 1414, layout: page1 }, { w: 1000, h: 1414, layout: terms }],
    )
    if (!r.ok) throw new Error(r.problems.join())
    const card = r.form.fields.find((f) => f.key === 'cardType')!
    expect(card.options).toEqual(['Verve', 'Others'])
    expect(card.place?.writeIn).toEqual({ Others: box(0.51, 0.195, 0.15, 0.018) })
    expect(r.form.fields.find((f) => f.key === 'customerName')?.place?.also).toEqual([{ page: 2, box: box(0.534, 0.563, 0.399, 0.016) }])
  })
})

describe('a label misprinted on the form', () => {
  it('“AUTORISED SIGNATORY” and “AUTHORISED SIGNATORY:”: two boxes with the same label take the two lines, in printed order', () => {
    const page: Layout = {
      words: [word('AUTORISED SIGNATORY', box(0.531, 0.67, 0.137, 0.008)), word('AUTHORISED SIGNATORY:', box(0.531, 0.7, 0.151, 0.008)), word('DATE:', box(0.531, 0.72, 0.037, 0.008))],
      spots: [spot('line', box(0.663, 0.662, 0.243, 0.016)), spot('line', box(0.677, 0.692, 0.231, 0.016)), spot('line', box(0.567, 0.712, 0.178, 0.016))],
    }
    const one = found('Authorised signatory 1 name', 'name', { printed_text: 'AUTHORISED SIGNATORY', box: box(0.259, 0.785, 0.377, 0.02) })
    const two = found('Authorised signatory 2 name', 'name', { printed_text: 'AUTHORISED SIGNATORY', box: box(0.259, 0.81, 0.377, 0.02) })
    const date = found('Date', 'date', { printed_text: 'DATE:', box: box(0.259, 0.84, 0.194, 0.02) })
    anchor([one, two, date], [{ layout: page, ratio: 1.414 }])
    expect([one.box!.y, two.box!.y, date.box!.y]).toEqual([0.662, 0.692, 0.712])
  })
})

describe('written again: only a name, only on a later page', () => {
  it('a “Date:” or a “Telephone” printed again elsewhere is a different answer, never a copy', () => {
    const page1: Layout = { words: [word('Date:', box(0.3, 0.1, 0.03, 0.01)), word('Telephone', box(0.1, 0.6, 0.06, 0.01))], spots: [spot('comb', box(0.33, 0.1, 0.14, 0.014), 6), spot('line', box(0.17, 0.6, 0.1, 0.02)), spot('line', box(0.17, 0.65, 0.3, 0.02))] }
    const page2: Layout = { words: [word('Date:', box(0.5, 0.2, 0.03, 0.01)), word('Telephone', box(0.1, 0.4, 0.06, 0.01))], spots: [spot('line', box(0.53, 0.2, 0.2, 0.02)), spot('line', box(0.17, 0.4, 0.2, 0.02))] }
    const date = found('Application date', 'date', { printed_text: 'Date:' })
    const phone = found('Telephone (home)', 'phone', { printed_text: 'Telephone' })
    anchor([date, phone], [{ layout: page1, ratio: 1.4 }, { layout: page2, ratio: 1.4 }])
    expect(date.copies).toBeUndefined()
    expect(phone.copies).toBeUndefined()
  })
})

describe('one box, listed once', () => {
  it('a box the reading listed twice, once for each earlier answer, is one question asked whatever the answer', () => {
    const r = normalise(
      raw([
        { label: 'Main account type', printed_text: 'Main Account', kind: 'choice', options: ['Savings Account', 'Current Account'] },
        { label: 'Main account number', printed_text: 'Please indicate account number', kind: 'account', box: box(0.11, 0.39, 0.35, 0.02), only_if: { box: 'Main account type', answer: 'Savings Account' } },
        { label: 'Main account number', printed_text: 'Please indicate account number', kind: 'account', box: box(0.11, 0.39, 0.35, 0.02), only_if: { box: 'Main account type', answer: 'Current Account' } },
        { label: 'Remarks', kind: 'text' },
        { label: 'Remarks', kind: 'text' },
      ]),
      'f',
      [{ w: 1000, h: 1414 }],
    )
    if (!r.ok) throw new Error(r.problems.join())
    const numbers = r.form.fields.filter((f) => f.kind === 'account')
    expect(numbers).toHaveLength(1)
    expect(numbers[0].when).toBeUndefined()
    // Two boxes with the same label and no place of their own stay two.
    expect(r.form.fields.filter((f) => f.label === 'Remarks')).toHaveLength(2)
  })
})
