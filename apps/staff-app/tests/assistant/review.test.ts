// P1: honest acknowledgements, required details before the review, and a calm review.
import { describe, expect, it } from 'vitest'
import type { AssistedRequest, FieldValue } from '../../src/types'
import { applyTurn } from '../../src/features/request/requestOps'
import { nextStep, readbackCard, respond, safeReply } from '../../src/features/assistant/agent'
import type { Interpretation } from '../../src/features/assistant/interpret'

const v = (value: string): FieldValue => ({ value, source: 'customer', at: 1 })
const req = (phase: AssistedRequest['phase'], values: AssistedRequest['values'], asking: AssistedRequest['asking'] = null) =>
  ({ phase, values, asking, chat: [], audit: [], version: 1, confirmedVersion: null, identity: { state: 'verified' } }) as unknown as AssistedRequest
const ai = (o: Partial<Interpretation>): Interpretation => ({ intent: 'answer', details: [], ask_for: [], declined: [], story: null, other_service: null, reply: null, ...o })
const valueOf = (t: ReturnType<typeof respond>, key: string) => t.values?.find((u) => u.key === key)?.value
const name = { customerName: v('Kehinde Ogundeyi') }
const full = {
  ...name,
  complaintType: v('Transfer not received'),
  amount: v('200000'),
  txnDate: v('2025-10-24'),
  txnType: v('Transfer'),
  channel: v('Mobile app'),
  txnRef: v('RF6678968'),
  resolution: v('Refund or reverse it'),
  phone: v('0902 044 5004'),
  email: v('emmanueloyerinde3017@gmail.com'),
  address: v('27, Ojodu Bridge, Abeokuta, Ogun State'),
  accountNumber: v('2059394884'),
}
const NOTED = /\bnoted\b|got it/i

describe('no false "Noted"', () => {
  it('"Not sure" for where it happened: no value, no "noted", the options offered', () => {
    const t = respond(req('ask', name, { key: 'channel', mode: 'ask' }), 'Not sure')
    expect(t.values ?? []).toHaveLength(0)
    expect(t.say.join(' ')).not.toMatch(NOTED)
    expect(t.say.at(-1)).toMatch(/^That’s okay\. Did it happen on the mobile app/)
    expect(t.asking).toMatchObject({ key: 'channel', unsure: true })
  })
  it('still not sure: marked as not known, and said plainly', () => {
    const t = respond(req('ask', name, { key: 'channel', mode: 'ask', unsure: true }), 'Not sure')
    expect(valueOf(t, 'channel')?.value).toBe('Not sure')
    expect(t.say[0]).toBe('No problem. I’ll mark it as not known for now.')
  })
  it('"I don’t have the reference": not provided, and the conversation continues', () => {
    const t = respond(req('ask', name, { key: 'txnRef', mode: 'ask' }), 'I don’t have the reference')
    expect(valueOf(t, 'txnRef')?.skipped).toBe(true)
    expect(t.say[0]).toBe('That’s alright. We can continue without it.')
  })
  it('the AI’s "decline" needs the customer’s own words: a phone number to the email question is not "no email"', () => {
    const t = respond(req('ask', name, { key: 'email', mode: 'ask' }), '09020445004.', ai({ intent: 'decline', declined: ['email'] }))
    expect(valueOf(t, 'email')).toBeUndefined()
    expect(t.say.join(' ')).not.toMatch(/continue without it/)
    expect(valueOf(respond(req('ask', name, { key: 'email', mode: 'ask' }), 'I no get email', ai({ intent: 'decline', declined: ['email'] })), 'email')?.skipped).toBe(true)
  })
  it('an unclear answer gets a clarifying question, not a success', () => {
    const t = respond(req('ask', name, { key: 'amount', mode: 'ask' }), 'zzz qqq')
    expect(t.values ?? []).toHaveLength(0)
    expect(t.say.join(' ')).not.toMatch(NOTED)
    expect(t.say.at(-1)).toMatch(/Sorry, I didn’t quite get that/)
  })
  it('"I don’t know" for a required detail: help offered, nothing noted', () => {
    const t = respond(req('ask', name, { key: 'amount', mode: 'ask' }), 'I don’t know')
    expect(t.values ?? []).toHaveLength(0)
    expect(t.say.at(-1)).toMatch(/^That’s okay\. .*staff member can help/)
  })
  it('the AI’s reply can never claim something was noted', () => {
    expect(safeReply('Noted. Do you have the transaction reference?')).toBeUndefined()
    expect(safeReply('Got it, thank you.')).toBeUndefined()
    expect(safeReply('I’ve added that for you.')).toBeUndefined()
    const t = respond(req('ask', name, { key: 'txnRef', mode: 'ask' }), 'Noted.', ai({ intent: 'smalltalk', reply: 'Noted. Do you have the transaction reference?' }))
    expect(t.say.join(' ')).not.toMatch(NOTED)
  })
})

describe('every required detail before the review', () => {
  const { txnType: _, ...noType } = full
  it('a missing type of transaction blocks the review; Assisa asks for it', () => {
    const step = nextStep(noType)
    expect(step.readback).toBeFalsy()
    expect(step.asking?.key).toBe('txnType')
    expect(step.say[0]).toMatch(/a transfer, a card payment, an ATM withdrawal/)
  })
  it('once given, the review starts', () => {
    expect(nextStep(full).readback).toBe(true)
  })
  it('an optional reference may be skipped; a required phone number may not', () => {
    expect(valueOf(respond(req('ask', name, { key: 'txnRef', mode: 'ask' }), 'no'), 'txnRef')?.skipped).toBe(true)
    expect(valueOf(respond(req('ask', name, { key: 'phone', mode: 'ask' }), 'no'), 'phone')).toBeUndefined()
  })
  it('an unconfirmed reading of a detail isn’t complete: it is checked first', () => {
    const unsure = { ...full, channel: { value: 'Mobile app', source: 'ai-inferred' as const, confidence: 0, at: 1 } }
    expect(nextStep(unsure).asking).toMatchObject({ key: 'channel', mode: 'check' })
  })
  it('"yes" at the review with a detail missing asks for it instead of confirming', () => {
    const t = respond(req('readback', noType), 'Yes, that’s correct')
    expect(t.confirm).toBeFalsy()
    expect(t.asking?.key).toBe('txnType')
  })
})

describe('a calm review', () => {
  it('a correction changes only that detail, updates the card, and doesn’t read everything again', () => {
    let r = req('readback', full)
    r = applyTurn(r, respond(r, 'The email is wrong. It should be kehinde.ogundeyi@gmail.com'))
    const t = r.chat.filter((m) => m.from === 'assistant').map((m) => m.text).join(' ')
    expect(r.values.email.value).toBe('kehinde.ogundeyi@gmail.com')
    expect(r.values.phone.value).toBe('0902 044 5004')
    expect(t).toMatch(/I’ve corrected the email address\. The review on your screen has been updated\. Is there anything else you’d like to change\?/)
    expect(t).not.toMatch(/Your name is|Is everything correct\?/)
    expect(readbackCard(r.values).find((row) => row.key === 'email')?.display).toBe('kehinde.ogun••••@gmail.com')
  })
  it('after a correction, "Yes, that’s correct" leads to the final confirmation; a bare "yes" asks which detail', () => {
    expect(respond(req('correct', full), 'Yes, that’s correct').say.at(-1)).toMatch(/Is everything on the screen correct now\?/)
    expect(respond(req('correct', full), 'Yes').say.at(-1)).toBe('Of course. Which detail would you like to correct?')
  })
  it('"that’s all" is never taken as the confirmation', () => {
    const t = respond(req('readback', full), 'That’s all')
    expect(t.confirm).toBeFalsy()
    expect(t.say[0]).toBe('Just to confirm: is everything on the screen correct?')
  })
  it('"What about the type of transaction?" is answered, not stored', () => {
    const t = respond(req('readback', full), 'What about type of transaction?')
    expect(t.values ?? []).toHaveLength(0)
    expect(t.say[0]).toMatch(/^The type of transaction is Transfer\. If that’s not right, just tell me the right one/)
  })
  // The customer's own details first, then what happened — the form's own order and its own two
  // parts. It used to run name → story → contact, which buried the home address and the account
  // number under four complaint details: the details people most want to check were the ones they
  // had to scroll to (the user's report, 15 Nov 2026).
  it('the card shows the customer’s own details first, then what happened', () => {
    expect(readbackCard(full).map((row) => row.label)).toEqual([
      'Customer name', 'Account number', 'Phone number', 'Email address', 'Home address',
      'What happened', 'Transaction date', 'Amount', 'Type of transaction', 'Where it happened',
      'Transaction reference / session ID', 'What the customer wants',
    ])
  })

  it('and says which part is which', () => {
    const card = readbackCard(full)
    expect(card.filter((r) => r.part === 'customer').map((r) => r.key)).toEqual(['customerName', 'accountNumber', 'phone', 'email', 'address'])
    expect(card.filter((r) => r.part === 'complaint').map((r) => r.key)).toEqual(['complaintType', 'txnDate', 'amount', 'txnType', 'channel', 'txnRef', 'resolution'])
    // The four details the customer is most likely to want to check are in the first five rows.
    const first = card.slice(0, 5).map((r) => r.key)
    for (const key of ['customerName', 'phone', 'address', 'accountNumber']) expect(first).toContain(key)
  })
})
