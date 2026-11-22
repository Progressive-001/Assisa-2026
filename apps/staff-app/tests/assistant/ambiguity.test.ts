// P0: no confident guessing. What the customer said, what Assisa (or the AI) thinks it means, and
// what the customer confirmed are kept apart; an important unclear detail is asked about first.
import { describe, expect, it } from 'vitest'
import type { AssistedRequest, FieldValue } from '../../src/types'
import { respond } from '../../src/features/assistant/agent'
import type { Interpretation } from '../../src/features/assistant/interpret'

const v = (value: string): FieldValue => ({ value, source: 'customer', at: 1 })
const req = (phase: AssistedRequest['phase'], values: AssistedRequest['values'], asking: AssistedRequest['asking'] = null) =>
  ({ phase, values, asking, chat: [] }) as unknown as AssistedRequest
const ai = (o: Partial<Interpretation>): Interpretation => ({ intent: 'answer', details: [], ask_for: [], declined: [], story: null, other_service: null, reply: null, ...o })
const valueOf = (t: ReturnType<typeof respond>, key: string) => t.values?.find((u) => u.key === key)?.value
const name = { customerName: v('Oyerinde Emmanuel'), accountNumber: v('0123456789'), phone: v('0803 123 4567'), email: v('ade@example.com'), address: v('12 Allen Avenue, Ikeja') }
const unclear = 'Okay, I tried to make transfer to a friend, which is 200,000. The transfer went through, but it is still showing my current balance.'

describe('an unclear outcome is asked about, not guessed', () => {
  it('rules: no complaint type is stored; Assisa asks what happened to the money', () => {
    const t = respond(req('story', name), unclear)
    expect(valueOf(t, 'complaintType')).toBeUndefined()
    expect(t.say.join(' ')).not.toMatch(/transfer not received/i)
    expect(t.asking?.key).toBe('complaintType')
    expect(t.say.at(-1)).toMatch(/Just to make sure I understand/)
  })
  it('AI: its guess is not kept either; Assisa asks the open question', () => {
    const t = respond(
      req('story', name),
      unclear,
      ai({ intent: 'story', details: [{ field: 'complaintType', value: 'Transfer not received', is_correction: false }, { field: 'amount', value: '200,000', is_correction: false }], story: 'I made a transfer of 200,000 to a friend. It went through, but my balance has not changed.' }),
    )
    expect(valueOf(t, 'complaintType')).toBeUndefined()
    expect(t.say.join(' ')).not.toMatch(/transfer not received/i)
    expect(t.asking).toMatchObject({ key: 'complaintType', mode: 'ask' })
    expect(t.say.at(-1)).toMatch(/Just to make sure I understand: did the money leave your account/)
  })
  it('a plain statement is enough: "it never reached him"', () => {
    const t = respond(req('story', name), 'I sent 5,000 naira by transfer yesterday but it never reached him')
    expect(valueOf(t, 'complaintType')?.value).toBe('Transfer not received')
  })
  it('"no" to the check asks the question again, with the options', () => {
    const asked = { ...name, complaintType: { value: 'Transfer not received', source: 'ai-inferred' as const, confidence: 0, at: 1 } }
    const t = respond(req('ask', asked, { key: 'complaintType', mode: 'check' }), 'No')
    expect(t.say.at(-1)).toMatch(/What went wrong/)
    expect(t.asking).toMatchObject({ key: 'complaintType', mode: 'ask' })
  })
})

describe('answers with weak evidence are checked first', () => {
  it('a bare "transfer" to "what happened?" is checked', () => {
    const t = respond(req('ask', name, { key: 'complaintType', mode: 'ask' }), 'transfer')
    expect(t.asking?.mode).toBe('check')
    expect(valueOf(t, 'complaintType')).toMatchObject({ source: 'ai-inferred', confidence: 0 })
  })
  it('tapping the option itself is enough', () => {
    expect(valueOf(respond(req('ask', name, { key: 'complaintType', mode: 'ask' }), 'Transfer not received'), 'complaintType')).toMatchObject({ value: 'Transfer not received', source: 'customer' })
  })
  it('"Last Tuesday" is checked, keeping the customer’s words', () => {
    const t = respond(req('ask', name, { key: 'txnDate', mode: 'ask' }), 'Last Tuesday')
    expect(t.asking?.mode).toBe('check')
    expect(valueOf(t, 'txnDate')?.heard).toBe('Last Tuesday')
    expect(t.say.at(-1)).toMatch(/you said “Last Tuesday”\. Do you mean/)
  })
  it('"yesterday" is clear enough', () => {
    expect(respond(req('ask', name, { key: 'txnDate', mode: 'ask' }), 'yesterday').asking?.key).not.toBe('txnDate')
  })
  it('every answer keeps the customer’s own words beside the value', () => {
    expect(valueOf(respond(req('ask', name, { key: 'amount', mode: 'ask' }), 'two hundred thousand naira'), 'amount')).toMatchObject({ value: '200000', heard: 'two hundred thousand naira' })
  })
})
