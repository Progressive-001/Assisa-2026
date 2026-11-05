// P0: names and identity are handled with care. A name is never shortened or replaced; a spoken
// name is checked; "verified by the bank" is only said after a real verification with a bank name;
// a dispute goes to staff once, without a loop, and blocks confirmation until it is reviewed.
import { describe, expect, it } from 'vitest'
import type { AssistedRequest, FieldValue } from '../../src/types'
import { applyIdentity, applyTurn, resolveIdentity } from '../../src/features/request/requestOps'
import { opening, respond } from '../../src/features/assistant/agent'
import type { Interpretation } from '../../src/features/assistant/interpret'
import { nameIn } from '../../src/features/assistant/understand'

const v = (value: string): FieldValue => ({ value, source: 'customer', at: 1 })
const ai = (o: Partial<Interpretation>): Interpretation => ({ intent: 'answer', details: [], ask_for: [], declined: [], story: null, other_service: null, reply: null, ...o })

function atName(): AssistedRequest {
  const blank = {
    id: 'AR-ID', workflowId: 'txn-complaint', branch: 'Yaba', staffName: 'A. Johnson', createdAt: 0, status: 'draft', phase: 'greet', asking: null, chat: [],
    notice: null, identity: { state: 'not-checked' }, narrative: '', quarantined: 0, values: {}, version: 0, confirmedVersion: null, handoff: 'sandbox', idempotencyKey: 'k', audit: [],
  } as unknown as AssistedRequest
  const r = applyTurn(blank, opening())
  return applyTurn(r, respond(r, 'Speak'))
}
const said = (r: AssistedRequest) => {
  const i = r.chat.map((m) => m.from).lastIndexOf('customer')
  return r.chat.slice(i + 1).filter((m) => m.from === 'assistant').map((m) => m.text).join(' ')
}

describe('names are kept as the customer gave them', () => {
  it('is never shortened: "Ogunde ìkẹyìn" keeps both parts and its accents', () => {
    expect(nameIn('Ogunde ìkẹyìn')).toBe('Ogunde Ìkẹyìn')
    expect(nameIn('Ogundeyi, Kehinde.')).toBe('Ogundeyi Kehinde')
  })
  it('the AI cannot shorten it either', () => {
    const r = atName()
    const t = respond(r, 'Ogunde ìkẹyìn', ai({ details: [{ field: 'customerName', value: 'Ogunde', is_correction: false }] }))
    expect(t.values?.[0]?.value.value).toBe('Ogunde Ìkẹyìn')
  })
  it('a typed spelling is kept exactly (capitals inside a name too)', () => {
    expect(nameIn('McDonald Adébáyọ̀')).toBe('McDonald Adébáyọ̀')
  })
  it('a spelled-out name is read as words', () => {
    expect(nameIn('O-G-U-N-D-E-Y-I K-E-H-I-N-D-E')).toBe('Ogundeyi Kehinde')
    expect(nameIn('O G U N D E Y I, K E H I N D E')).toBe('Ogundeyi Kehinde')
  })
})

describe('a spoken name is checked before it counts', () => {
  it('is said back, with a chance to spell it', () => {
    let r = atName()
    r = applyTurn(r, respond(r, 'Ogunde ìkẹyìn', undefined, { spoken: true }))
    expect(r.asking).toMatchObject({ key: 'customerName', mode: 'check', resume: 'name' })
    expect(said(r)).toMatch(/Just to be sure I got your name right: Ogunde Ìkẹyìn, spelled O, G, U, N, D, E, then I, K, E, Y, I, N\. Is that correct\? If not, please spell it/)
    expect(r.values.customerName?.checked).toBeUndefined()
    // "No" → spell it → the spelled name is said back too (letters can be misheard), "yes" → on
    // to the identity check.
    r = applyTurn(r, respond(r, 'No', undefined, { spoken: true }))
    expect(said(r)).toMatch(/Please spell your name/)
    r = applyTurn(r, respond(r, 'O-G-U-N-D-E-Y-I K-E-H-I-N-D-E', undefined, { spoken: true }))
    expect(r.values.customerName?.value).toBe('Ogundeyi Kehinde')
    expect(said(r)).toMatch(/So your name is Ogundeyi Kehinde, spelled O, G, U, N, D, E, Y, I, then K, E, H, I, N, D, E\. Is that right\?/)
    r = applyTurn(r, respond(r, 'Yes', undefined, { spoken: true }))
    expect(r.values.customerName).toMatchObject({ value: 'Ogundeyi Kehinde', checked: true })
    expect(r.phase).toBe('identity')
  })
  it('"yes" confirms it and goes on', () => {
    let r = atName()
    r = applyTurn(r, respond(r, 'Kehinde Ogundeyi', undefined, { spoken: true }))
    r = applyTurn(r, respond(r, 'Yes'))
    expect(r.values.customerName).toMatchObject({ value: 'Kehinde Ogundeyi', checked: true })
    expect(r.phase).toBe('identity')
  })
  it('a typed name goes straight on', () => {
    const r = atName()
    expect(respond(r, 'Kehinde Ogundeyi').phase).toBe('identity')
  })
})

describe('"verified by the bank" only after a real verification with a bank name', () => {
  it('the demo check (no bank name) leaves the name the customer’s own, and correctable', () => {
    let r = atName()
    r = applyTurn(r, respond(r, 'Ogunde Ikeyin'))
    r = applyIdentity(r, 'verified', 'IDV-1')
    expect(r.values.customerName?.verified).toBeUndefined()
    expect(r.identity.bankName).toBeUndefined()
    r = applyTurn(r, respond(r, 'That name is not correct. My name is Ogundeyi Kehinde.'))
    expect(r.values.customerName?.value).toBe('Ogundeyi Kehinde')
    expect(said(r)).not.toMatch(/verified|bank’s record/i)
  })
})

describe('a dispute of the bank’s name goes to staff, once, without a loop', () => {
  const verified = () => {
    let r = atName()
    r = applyTurn(r, respond(r, 'Ogunde'))
    return applyIdentity(r, 'verified', 'IDV-2', { customerName: 'Ogundeyi Kehinde' })
  }
  it('the bank’s name and the customer’s are kept apart', () => {
    const r = verified()
    expect(r.values.customerName).toMatchObject({ value: 'Ogundeyi Kehinde', source: 'system', verified: true })
    expect(r.identity.bankName).toBe('Ogundeyi Kehinde')
    expect(r.staffChecks?.[0]).toMatchObject({ key: 'customerName', said: 'Ogunde' })
  })
  it('a dispute is not applied; staff review it; repeating it doesn’t loop', () => {
    let r = verified()
    r = applyTurn(r, respond(r, 'That name is not correct. My name is Ogundeyi Kehinde Samuel.'))
    expect(r.values.customerName?.value).toBe('Ogundeyi Kehinde')
    expect(r.identity).toMatchObject({ state: 'needs-review', disputedName: 'Ogundeyi Kehinde Samuel', disputes: 1 })
    expect(said(r)).toMatch(/I have a different name on the bank’s record\. Since you’ve said it isn’t correct, I’ll ask the staff member to review it/)
    r = applyTurn(r, respond(r, 'My name is Ogundeyi Kehinde Samuel!'))
    expect(said(r)).toMatch(/^I understand\. The staff member will review your name with you\./)
    r = applyTurn(r, respond(r, 'My name is Ogundeyi Kehinde Samuel'))
    expect(said(r)).not.toMatch(/bank’s record|review your name/)
    expect(r.values.customerName?.value).toBe('Ogundeyi Kehinde')
    expect(r.staffChecks?.filter((c) => c.said === 'Ogundeyi Kehinde Samuel')).toHaveLength(1)
  })
  it('confirmation waits for the staff review; then it can go ahead', () => {
    let r = verified()
    r = applyTurn(r, respond(r, 'My name is Ogundeyi Kehinde Samuel'))
    const rest = { complaintType: v('Debited twice'), amount: v('5000'), txnDate: v('2026-10-30'), txnType: v('Card payment'), channel: v('POS terminal'), txnRef: { value: '', source: 'customer' as const, skipped: true, at: 1 }, resolution: v('Refund or reverse it'), phone: v('0803 123 4567'), email: { value: '', source: 'customer' as const, skipped: true, at: 1 }, address: v('12 Allen Avenue, Ikeja'), accountNumber: v('0123456789') }
    r = { ...r, phase: 'readback', values: { ...r.values, ...rest } }
    r = applyTurn(r, respond(r, 'Yes, that’s correct'))
    expect(r.confirmedVersion).toBeNull()
    expect(said(r)).toMatch(/staff member needs to review your name/)
    r = resolveIdentity(r, 'A. Johnson')
    expect(r.identity.state).toBe('verified')
    r = applyTurn(r, respond(r, 'Yes, that’s correct'))
    expect(r.confirmedVersion).toBe(r.version)
  })
})
