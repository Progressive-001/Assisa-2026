// Corrections: ordinary details are acknowledged; corrected critical details must be confirmed
// explicitly before anything is sent. And one steady style of acknowledgement.
import { describe, expect, it } from 'vitest'
import { fieldDef } from '../../src/data/workflow'
import type { AssistedRequest, FieldValue } from '../../src/types'
import { withCorrection } from '../../src/features/request/fields'
import { withValue } from '../../src/features/request/requestOps'
import { readback, respond } from '../../src/features/assistant/agent'

const v = (value: string): FieldValue => ({ value, source: 'customer', at: 1 })
const req = (phase: AssistedRequest['phase'], values: AssistedRequest['values'], asking: AssistedRequest['asking'] = null) =>
  ({ phase, values, asking, chat: [], audit: [], version: 3, confirmedVersion: 3 }) as unknown as AssistedRequest
const full = {
  customerName: v('Oyerinde Emmanuel'),
  complaintType: v('Transfer not received'),
  amount: v('250000'),
  txnDate: v('2026-10-31'),
  channel: v('Mobile app'),
  txnRef: { value: '', source: 'customer' as const, skipped: true, at: 1 },
  resolution: v('Refund or reverse it'),
  txnType: v('Transfer'),
  phone: v('0902 044 5004'),
  email: v('emmanueltosin@gmail.com'),
  address: v('27 Ojodu Bridge, Abeokuta'),
  accountNumber: v('0100984302'),
}

describe('corrections and confirmation', () => {
  it('a corrected critical detail is marked; an ordinary one is not', () => {
    expect(withCorrection(fieldDef('amount'), v('250000'), { value: '200000', source: 'customer' }).corrected).toBe(true)
    expect(withCorrection(fieldDef('phone'), v('0902 044 5004'), { value: '0803 123 4567', source: 'customer' }).corrected).toBeUndefined()
    // The first time a detail is given is not a correction.
    expect(withCorrection(fieldDef('amount'), undefined, { value: '200000', source: 'customer' }).corrected).toBeUndefined()
  })
  it('a critical correction during the review is acknowledged briefly, then named at the final confirmation', () => {
    const t = respond(req('readback', full), 'No, the amount is 200,000')
    expect(t.values?.[0]).toMatchObject({ key: 'amount', value: { value: '200000' } })
    // No full read-back again: a short line, and the card on screen is updated.
    expect(t.say.join(' ')).toMatch(/I’ve corrected the amount to ₦200,000\. The review on your screen has been updated\. Is there anything else you’d like to change\?/)
    expect(t.phase).toBe('correct')
    const after = { ...full, amount: { ...v('200000'), corrected: true } }
    const done = respond(req('correct', after), 'No, that’s all')
    expect(done.say.join(' ')).toMatch(/You corrected the amount, now ₦200,000\. Is everything on the screen correct now\?/)
    expect(done.phase).toBe('readback')
  })
  it('an ordinary correction is acknowledged and the conversation carries on, with nothing extra to confirm', () => {
    const t = respond(req('ask', { customerName: v('Oyerinde Emmanuel'), phone: v('0902 044 5004') }, { key: 'amount', mode: 'ask' }), 'Sorry, my phone number is 0803 123 4567')
    expect(t.say[0]).toMatch(/^Of course\. I’ve corrected the phone number\. It now ends in 4567\.$/)
    expect(t.asking?.key).toBe('amount')
    expect(readback({ ...full, phone: { ...v('0803 123 4567') } }).say[0]).not.toMatch(/You corrected/)
  })
  it('a staff change to a critical detail also needs the customer’s confirmation again', () => {
    const r = { ...req('confirmed', full), values: full } as AssistedRequest
    const next = withValue(r, 'amount', { value: '200000', source: 'staff' }, 'A. Johnson')
    expect(next.values.amount.corrected).toBe(true)
    expect(next.confirmedVersion).toBeNull()
    expect(readback(next.values).say[0]).toMatch(/You corrected the amount/)
  })
})

describe('one steady style of acknowledgement', () => {
  it('notes an answer as “Thank you.” or “Okay.”, then “I’ve noted …”', () => {
    const t = respond(req('ask', { customerName: v('Ada') }, { key: 'amount', mode: 'ask' }), '5,000 naira')
    expect(t.say[0]).toMatch(/^(Thank you|Okay)\. I’ve noted ₦5,000\.$/)
  })
  it('a decline is “That’s alright. We can continue without it.”', () => {
    const t = respond(req('ask', { customerName: v('Ada') }, { key: 'txnRef', mode: 'ask' }), 'I don’t have one')
    expect(t.say[0]).toBe('That’s alright. We can continue without it.')
  })
})
