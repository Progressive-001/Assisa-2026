// A spoken email is spelled back before it counts, so a customer who can't read the screen can
// check it by ear. A typed email is the customer's own and isn't spelled.
import { describe, expect, it } from 'vitest'
import type { AssistedRequest, FieldValue } from '../../src/types'
import { applyTurn } from '../../src/features/request/requestOps'
import { respond } from '../../src/features/assistant/agent'
import { spellEmail } from '../../src/features/assistant/answers'
import { keepable } from '../../src/features/voice/keepable'

const v = (value: string): FieldValue => ({ value, source: 'customer', at: 1 })
const SPOKEN = { spoken: true }

/** Everything filled in except what a test leaves out. */
const ALL = {
  customerName: v('Adeniyi Adejumo'),
  complaintType: v('Debited twice'),
  amount: v('5000'),
  txnDate: v('2026-10-30'),
  txnType: v('Card payment'),
  channel: v('POS terminal'),
  txnRef: { value: '', source: 'customer' as const, skipped: true, at: 1 },
  resolution: v('Refund or reverse it'),
  description: v('I was charged twice for one payment at a shop.'),
  phone: v('0803 123 4567'),
  address: v('12 Allen Avenue, Ikeja'),
  accountNumber: v('0123456789'),
}

function request(phase: AssistedRequest['phase'], values: AssistedRequest['values'], asking: AssistedRequest['asking'] = null): AssistedRequest {
  return {
    id: 'AR-TEST', workflowId: 'txn-complaint', branch: 'Yaba Branch', staffName: 'A. Johnson', createdAt: 1,
    status: 'draft', phase, asking, chat: [], notice: null, identity: { state: 'verified' }, narrative: '',
    quarantined: 0, values, version: 0, confirmedVersion: null, handoff: 'sandbox', idempotencyKey: 'k', audit: [],
  } as AssistedRequest
}

const said = (r: AssistedRequest) => r.chat.filter((m) => m.from === 'assistant').at(-1)?.text ?? ''
const askedForEmail = () => {
  const { address: _a, accountNumber: _n, ...rest } = ALL
  return request('ask', rest, { key: 'email', mode: 'ask' })
}

describe('spelling a spoken email back', () => {
  it('spells the part before the @ letter by letter, the provider as words', () => {
    expect(spellEmail('adeniyiadejumo221@gmail.com')).toBe('A, D, E, N, I, Y, I, A, D, E, J, U, M, O, 2, 2, 1, at gmail dot com')
    expect(spellEmail('chi.eze_7-a@yahoo.co.uk')).toBe('C, H, I, dot, E, Z, E, underscore, 7, dash, A, at yahoo dot co dot uk')
  })

  it('a spoken email is spelled back and asked about; "yes" carries on', () => {
    let r = askedForEmail()
    r = applyTurn(r, respond(r, 'adeniyi adejumo two two one at gmail dot com', undefined, SPOKEN))
    expect(r.values.email?.value).toBe('adeniyiadejumo221@gmail.com')
    expect(r.values.email?.checked).toBeFalsy()
    expect(r.asking).toMatchObject({ key: 'email', mode: 'check' })
    expect(said(r)).toBe('Thank you. Let me spell it back, so you can check: A, D, E, N, I, Y, I, A, D, E, J, U, M, O, 2, 2, 1, at gmail dot com. Is that right?')
    r = applyTurn(r, respond(r, 'Yes', undefined, SPOKEN))
    expect(r.values.email).toMatchObject({ value: 'adeniyiadejumo221@gmail.com', checked: true })
    expect(r.asking?.key).toBe('address')
  })

  it('a typed email is taken as typed, not spelled', () => {
    let r = askedForEmail()
    r = applyTurn(r, respond(r, 'ade221@gmail.com'))
    expect(r.values.email?.value).toBe('ade221@gmail.com')
    expect(said(r)).not.toMatch(/spell/)
    expect(r.asking?.key).toBe('address')
  })

  it('"no" asks for it again; after two misses it also goes in the typing box', () => {
    let r = askedForEmail()
    r = applyTurn(r, respond(r, 'ade two two one at gmail dot com', undefined, SPOKEN))
    r = applyTurn(r, respond(r, 'No', undefined, SPOKEN))
    expect(r.asking).toMatchObject({ key: 'email', mode: 'ask', misses: 1 })
    r = applyTurn(r, respond(r, 'adeh two two one at gmail dot com', undefined, SPOKEN))
    expect(said(r)).toMatch(/^Thank you, I’ve changed your email address\. Let me spell it back, so you can check: A, D, E, H, 2, 2, 1, at gmail dot com\. Is that right\?$/)
    expect(r.asking?.prefill).toBeUndefined()
    // Said straight out instead of "no": a miss too.
    r = applyTurn(r, respond(r, 'adey two two one at gmail dot com', undefined, SPOKEN))
    expect(r.values.email?.value).toBe('adey221@gmail.com')
    expect(said(r)).toMatch(/A, D, E, Y, 2, 2, 1, at gmail dot com\. Is that right\? If not, please correct it in the box below\.$/)
    expect(r.asking).toMatchObject({ key: 'email', mode: 'check', misses: 2, prefill: 'adey221@gmail.com' })
  })

  it('a spoken correction after the read-back is spelled too, then back to the review', () => {
    let r = request('readback', { ...ALL, email: v('ade@gmail.com') })
    r = applyTurn(r, respond(r, 'My email is adeniyi two two one at gmail dot com', undefined, SPOKEN))
    expect(r.values.email?.value).toBe('adeniyi221@gmail.com')
    expect(r.asking).toMatchObject({ key: 'email', mode: 'check', fix: true })
    expect(said(r)).toMatch(/I’ve changed your email address\. Let me spell it back, so you can check: A, D, E, N, I, Y, I, 2, 2, 1, at gmail dot com/)
    r = applyTurn(r, respond(r, 'Yes', undefined, SPOKEN))
    expect(r.values.email).toMatchObject({ value: 'adeniyi221@gmail.com', checked: true })
    expect(r.asking?.key).not.toBe('email')
    expect(['correct', 'readback']).toContain(r.phase)
  })

  it('a spelled line is never kept as a saved voice clip', () => {
    const values = { email: v('ade@gmail.com') }
    expect(keepable('Let me spell it back, so you can check: A, D, E, at gmail dot com. Is that right?', { values })).toBe(false)
    expect(keepable('Let me spell it back, so you can check: B, O, L, A, at yahoo dot com. Is that right?', { values: {} })).toBe(false)
    expect(keepable('What’s your home address?', { values })).toBe(true)
  })
})
