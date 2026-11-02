// P0: privacy-safe read-back. The exact value (for submission), what the screen shows and what is
// said aloud are separate; the read-back never shows or says private details in full.
import { describe, expect, it } from 'vitest'
import { fieldDef } from '../../src/data/workflow'
import type { AssistedRequest, FieldValue } from '../../src/types'
import { submissionPayload } from '../../src/features/request/payload'
import { readback, readbackCard, respond } from '../../src/features/assistant/agent'
import { present } from '../../src/features/assistant/answers'

const v = (value: string): FieldValue => ({ value, source: 'customer', at: 1 })
const values = {
  customerName: v('Oyerinde Emmanuel'),
  complaintType: v('Transfer not received'),
  amount: v('200000'),
  txnDate: v('2026-10-31'),
  channel: v('Mobile app'),
  txnRef: { value: '', source: 'customer' as const, skipped: true, at: 1 },
  resolution: v('Refund or reverse it'),
  txnType: v('Transfer'),
  phone: v('0902 044 5004'),
  email: v('emmanueltosin3017@gmail.com'),
  address: v('27, Olumorefẹdayo Estate, Ojodu Bridge, Abeokuta, Ogun State'),
  accountNumber: v('2059394884'),
}
const PRIVATE = ['2059394884', '0902 044 5004', '09020445004', 'emmanueltosin3017', '27, Olumorefẹdayo', 'Olumorefẹdayo Estate']

describe('three forms of a private detail', () => {
  it('account, phone, email and address are masked on screen and in speech, never in the value', () => {
    expect(present(fieldDef('accountNumber'), '2059394884')).toEqual({ value: '2059394884', display: '••••••4884', speak: 'ending in 4884' })
    expect(present(fieldDef('phone'), '0902 044 5004')).toMatchObject({ value: '0902 044 5004', display: '••••5004', speak: 'ending in 5004' })
    expect(present(fieldDef('email'), 'emmanueltosin3017@gmail.com')).toMatchObject({ value: 'emmanueltosin3017@gmail.com', display: 'emmanueltosin••••@gmail.com', speak: undefined })
    expect(present(fieldDef('address'), values.address.value)).toMatchObject({ display: '•••, Abeokuta, Ogun State', speak: undefined })
  })
  it('ordinary details are shown and said in full', () => {
    expect(present(fieldDef('amount'), '200000')).toMatchObject({ display: '₦200,000', speak: '₦200,000' })
  })
})

describe('the final read-back', () => {
  it('the card on screen shows no private detail in full', () => {
    const card = readbackCard(values)
    const shown = card.map((r) => r.display).join(' | ')
    for (const p of PRIVATE) expect(shown).not.toContain(p)
    expect(card.find((r) => r.key === 'accountNumber')?.display).toBe('••••••4884')
    expect(card.find((r) => r.key === 'amount')?.display).toBe('₦200,000')
  })
  it('what is said aloud has no private detail in full either', () => {
    const said = readback(values).say.join(' ')
    for (const p of PRIVATE) expect(said).not.toContain(p)
    expect(said).toMatch(/account number ends in 4884/)
  })
  it('is consistent with what was said when the detail was given', () => {
    const t = respond({ phase: 'ask', values: { customerName: values.customerName }, asking: { key: 'accountNumber', mode: 'ask' }, chat: [] } as unknown as AssistedRequest, '2059394884')
    expect(t.say[0]).toMatch(/ending in 4884/)
    expect(readbackCard({ ...values }).find((r) => r.key === 'accountNumber')?.display).toMatch(/4884$/)
  })
  it('an email is noted without saying it aloud', () => {
    const t = respond({ phase: 'ask', values: { customerName: values.customerName }, asking: { key: 'email', mode: 'ask' }, chat: [] } as unknown as AssistedRequest, 'emmanueltosin3017@gmail.com')
    expect(t.say[0]).toMatch(/I’ve noted your email address\./)
    expect(t.say.join(' ')).not.toContain('emmanueltosin3017')
  })
})

describe('what is submitted', () => {
  it('has every exact value, unmasked', () => {
    const payload = submissionPayload({ values })
    expect(payload).toMatchObject({ accountNumber: '2059394884', phone: '0902 044 5004', email: 'emmanueltosin3017@gmail.com', address: values.address.value, amount: '200000', txnRef: '' })
  })
})
