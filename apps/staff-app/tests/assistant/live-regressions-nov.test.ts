// Regressions from the user's live tests (5 Nov 2026). Each one failed live; each must stay fixed.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import type { AssistedRequest, FieldValue } from '../../src/types'
import { respond } from '../../src/features/assistant/agent'
import type { Interpretation } from '../../src/features/assistant/interpret'
import { date } from '../../src/features/assistant/understand'

const v = (value: string, at = 1): FieldValue => ({ value, source: 'customer', at })
const req = (phase: AssistedRequest['phase'], values: AssistedRequest['values'], asking: AssistedRequest['asking'] = null) =>
  ({ phase, values, asking, chat: [] }) as unknown as AssistedRequest
const ai = (o: Partial<Interpretation>): Interpretation => ({ intent: 'answer', details: [], ask_for: [], declined: [], story: null, other_service: null, reply: null, ...o })
const valueOf = (t: ReturnType<typeof respond>, key: string) => t.values?.find((u) => u.key === key)?.value.value
const said = (t: ReturnType<typeof respond>) => t.say.join(' ')

// The live test was on Thursday 5 November 2026.
const THURSDAY = new Date(2026, 10, 5, 9, 0)
beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(THURSDAY)
})
afterAll(() => vi.useRealTimers())

describe('"last week Wednesday" is the Wednesday of last week, not this week', () => {
  it('both ways of saying it', () => {
    expect(date('last week Wednesday', THURSDAY)?.value).toBe('2026-10-28')
    expect(date('The debit was last week Wednesday.', THURSDAY)?.value).toBe('2026-10-28')
    expect(date('Wednesday last week', THURSDAY)?.value).toBe('2026-10-28')
    expect(date('last week Monday', new Date(2026, 10, 2))?.value).toBe('2026-10-26') // said on a Monday
    expect(date('last week Sunday', THURSDAY)?.value).toBe('2026-11-01')
  })
  it('still checked with the customer, with the date read out', () => {
    const t = respond(req('ask', { customerName: v('Adelakun Tolu') }, { key: 'txnDate', mode: 'ask' }), 'The debit was last week Wednesday.')
    expect(said(t)).toContain('Wed, 28 Oct 2026')
  })
  it('a day ruled out is not the date', () => {
    expect(date('Last week Wednesday, not yesterday.', THURSDAY)?.value).toBe('2026-10-28')
    expect(date('Wednesday, not Thursday', THURSDAY)?.value).toBe('2026-11-04')
    // Ordinary days are unchanged.
    expect(date('yesterday', THURSDAY)?.value).toBe('2026-11-04')
    expect(date('Wednesday', THURSDAY)?.value).toBe('2026-11-04')
  })
})

describe('a "correction" that comes to the same date', () => {
  const values = { customerName: v('Adelakun Tolu'), txnDate: { value: '2026-11-04', source: 'ai-inferred' as const, confidence: 0.7, heard: 'Wednesday', at: 2 } }
  it('is not announced as corrected: Assisa asks plainly instead', () => {
    const t = respond(req('ask', values, { key: 'txnDate', mode: 'check' }), 'Wednesday.')
    expect(said(t)).not.toContain('corrected')
    expect(said(t)).toContain('I still have Wed, 4 Nov 2026. Is that right?')
    expect(t.asking).toMatchObject({ key: 'txnDate', mode: 'check' })
  })
  it('"last week Wednesday, yesterday" now gives last week’s Wednesday, a real correction', () => {
    const t = respond(req('ask', values, { key: 'txnDate', mode: 'check' }), 'Last week Wednesday, not yesterday.')
    expect(valueOf(t, 'txnDate')).toBe('2026-10-28')
  })
})

describe('putting the date right while Assisa asks the next question', () => {
  it('"I said last week Wednesday, not yesterday" corrects the date', () => {
    const values = { customerName: v('Adelakun Tolu'), txnDate: v('2026-11-04', 2) }
    const t = respond(req('ask', values, { key: 'channel', mode: 'ask' }), 'I said last week Wednesday, not yesterday.')
    expect(valueOf(t, 'txnDate')).toBe('2026-10-28')
    expect(said(t)).not.toContain('didn’t quite get that')
  })
})

describe('"something else" after the clarifying question', () => {
  const values = { customerName: v('Adelakun Tolu'), txnType: v('Transfer') }
  const asking = { key: 'complaintType', mode: 'ask' as const, tries: 1 }
  it('is taken as the answer, not met with the same question again', () => {
    const t = respond(req('ask', values, asking), 'Yes, my balance didn’t change, and after logging out and logging in, my balance is still, so I think it is something else.')
    expect(valueOf(t, 'complaintType')).toBe('Something else')
    expect(said(t)).not.toContain('Just to make sure I understand')
  })
  it('still unclear the second time: the buttons and the staff member, not the same question', () => {
    const t = respond(req('ask', values, asking), 'My balance didn’t change.')
    expect(said(t)).not.toContain('Just to make sure I understand')
    expect(said(t)).toContain('tap one of the answers')
  })
  it('the story itself asks it once, and counts it as asked', () => {
    const story = 'I made the transfer to my friend, the transfer reached him, but on my end my balance didn’t change.'
    const t = respond(req('story', { customerName: v('Adelakun Tolu'), accountNumber: v('0123456789'), phone: v('0803 123 4567'), email: v('ade@example.com'), address: v('12 Allen Avenue, Ikeja') }), story)
    expect(said(t)).toContain('Just to make sure I understand')
    expect(t.asking).toMatchObject({ key: 'complaintType', tries: 1 })
  })
})

describe('putting the address right while Assisa asks for the account number', () => {
  const values = {
    customerName: v('Oyerinde Emmanuel'),
    phone: v('0705 439 4884'),
    address: v('Number 13, Olomoro Street, Ojodu Bridge, Abeokuta, Ogun State', 2),
  }
  const line = 'No, no, you can remove that number away from thirteen, and it is Olumore, not Olumoro. Two zero five nine three nine four eight eight four.'
  it('the word is removed, and the street said slightly differently is still found', () => {
    const t = respond(req('ask', values, { key: 'accountNumber', mode: 'ask' }), line)
    expect(valueOf(t, 'address')).toBe('13, Olumore Street, Ojodu Bridge, Abeokuta, Ogun State')
  })
  it('with the AI reading the account number, both are taken in one go', () => {
    const t = respond(req('ask', values, { key: 'accountNumber', mode: 'ask' }), line, ai({ details: [{ field: 'accountNumber', value: '2059394884', is_correction: false }] }))
    expect(valueOf(t, 'address')).toBe('13, Olumore Street, Ojodu Bridge, Abeokuta, Ogun State')
    expect(valueOf(t, 'accountNumber')).toBe('2059394884')
  })
  it('a near spelling never changes a word that isn’t close', () => {
    const t = respond(req('ask', values, { key: 'accountNumber', mode: 'ask' }), 'It is Ikeja, not Lagos. 2059394884')
    expect(valueOf(t, 'address')).toBeUndefined()
  })
})
