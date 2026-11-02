// P0: corrections at any point, to any detail, several at once, and never guessing the target.
// Rules only here (no AI), so these run free; the AI path is covered in conversation.test.ts.
import { describe, expect, it } from 'vitest'
import type { AssistedRequest, FieldValue } from '../../src/types'
import { respond } from '../../src/features/assistant/agent'
import type { Interpretation } from '../../src/features/assistant/interpret'

const v = (value: string): FieldValue => ({ value, source: 'customer', at: 1 })
const req = (phase: AssistedRequest['phase'], values: AssistedRequest['values'], asking: AssistedRequest['asking'] = null) =>
  ({ phase, values, asking, chat: [] }) as unknown as AssistedRequest
const ai = (o: Partial<Interpretation>): Interpretation => ({ intent: 'answer', details: [], ask_for: [], declined: [], story: null, other_service: null, reply: null, ...o })
const valueOf = (t: ReturnType<typeof respond>, key: string) => t.values?.find((u) => u.key === key)?.value
const ask = (key: string) => ({ key, mode: 'ask' as const })

const given = {
  customerName: v('Oyerinde Emmanuel'),
  complaintType: v('Transfer not received'),
  amount: v('200000'),
  txnDate: v('2026-10-31'),
  phone: v('0902 054 5004'),
  email: v('test@gmail.com'),
}
const full = {
  ...given,
  channel: v('Mobile app'),
  txnRef: { value: '', source: 'customer' as const, skipped: true, at: 1 },
  resolution: v('Refund or reverse it'),
  txnType: v('Transfer'),
  address: v('123 Main Street, Ikeja'),
  accountNumber: v('2059394884'),
}

describe('A. correcting the current or the last answer', () => {
  it('"Sorry, 150,000" right after the amount', () => {
    const t = respond(req('ask', given, ask('txnDate')), 'Sorry, 150,000')
    expect(valueOf(t, 'amount')?.value).toBe('150000')
    expect(t.asking?.key).toBe('txnDate')
  })
  it('"The amount should be 150,000, not 200,000."', () => {
    expect(valueOf(respond(req('ask', given, ask('address')), 'The amount should be 150,000, not 200,000.'), 'amount')?.value).toBe('150000')
  })
})

describe('not corrections', () => {
  it('"no, I don’t have one" declines the reference; the word "one" is not an amount', () => {
    const t = respond(req('ask', given, ask('txnRef')), 'no, I don’t have one')
    expect(valueOf(t, 'txnRef')?.skipped).toBe(true)
    expect(valueOf(t, 'amount')).toBeUndefined()
  })
  it('"No, I want my money back" answers what the customer wants', () => {
    expect(valueOf(respond(req('ask', given, ask('resolution')), 'No, I want my money back'), 'resolution')?.value).toBe('Refund or reverse it')
  })
  it('an address that mentions a phone shop is still just the address', () => {
    expect(valueOf(respond(req('ask', given, ask('address')), '12 Allen Avenue, near the phone shop, Ikeja'), 'address')?.value).toBe('12 Allen Avenue, near the phone shop, Ikeja')
  })
})

describe('B. correcting an earlier detail while asked something else', () => {
  it('"Actually, the email should be new@gmail.com" while asked the address', () => {
    const t = respond(req('ask', given, ask('address')), 'Actually, the email should be new@gmail.com')
    expect(valueOf(t, 'email')?.value).toBe('new@gmail.com')
    expect(t.asking?.key).toBe('address')
  })
  it('"My email is wrong. It should be emmanueltosin3017@gmail.com."', () => {
    expect(valueOf(respond(req('ask', given, ask('address')), 'My email is wrong. It should be emmanueltosin3017@gmail.com.'), 'email')?.value).toBe('emmanueltosin3017@gmail.com')
  })
  it('"The date I gave you is wrong. It was October 16."', () => {
    expect(valueOf(respond(req('ask', given, ask('address')), 'The date I gave you is wrong. It was October 16.'), 'txnDate')?.value).toMatch(/-10-16$/)
  })
  it('"No, not five four. It is four four." fixes those digits in the phone number', () => {
    const t = respond(req('ask', given, ask('email')), 'No, not five four. It is four four.')
    expect(valueOf(t, 'phone')?.value).toBe('0902 044 5004')
    expect(t.asking?.key).toBe('email')
  })
  it('"It should end in 5044" fixes the end of the phone number', () => {
    expect(valueOf(respond(req('ask', given, ask('address')), 'My phone number is wrong. It should end in 5044.'), 'phone')?.value).toBe('0902 054 5044')
  })
})

describe('C. an answer and a correction in one message', () => {
  it('"123 Main Street. Also, my phone number is wrong." keeps the address and asks for the phone', () => {
    const t = respond(req('ask', given, ask('address')), '123 Main Street, Ikeja. Also, my phone number is wrong.')
    expect(valueOf(t, 'address')?.value).toBe('123 Main Street, Ikeja')
    expect(t.asking?.key).toBe('phone')
    expect(t.say.join(' ')).toMatch(/phone number/)
  })
})

describe('D. an unknown target is asked about, never guessed', () => {
  it('"No, something is wrong" at the read-back asks which detail', () => {
    const t = respond(req('readback', full), 'No, something is wrong')
    expect(t.phase).toBe('correct')
    expect(t.say.at(-1)).toBe('No problem. Which detail would you like to correct?')
  })
  it('even when the AI wrongly names a detail', () => {
    const t = respond(req('readback', full), 'No, something is wrong', ai({ intent: 'correction', ask_for: ['customerName'] }))
    expect(t.phase).toBe('correct')
    expect(t.say.at(-1)).not.toMatch(/name/)
  })
  it('"The email." then asks for the correct email', () => {
    const t = respond(req('correct', full), 'The email.')
    expect(t.asking).toMatchObject({ key: 'email', fix: true })
    expect(t.say[0]).toMatch(/correct email address/)
  })
  it('"The name is correct, but my email…" is about the email, not the name', () => {
    const t = respond(req('correct', full), 'The name is correct, but my email is wrong')
    expect(t.asking?.key).toBe('email')
  })
})

describe('E. several corrections at once', () => {
  it('"My phone is wrong and my email should be abc3017@gmail.com."', () => {
    const t = respond(req('ask', given, ask('address')), 'My phone is wrong and my email should be abc3017@gmail.com.')
    expect(valueOf(t, 'email')?.value).toBe('abc3017@gmail.com')
    expect(t.asking?.key).toBe('phone')
  })
  it('two values corrected in one breath are both changed and both acknowledged', () => {
    const t = respond(req('ask', given, ask('address')), 'Actually, my phone number is wrong. It should end in 5044, and the email I gave you earlier should be emmanueltosin3017@gmail.com.')
    expect(valueOf(t, 'phone')?.value).toBe('0902 054 5044')
    expect(valueOf(t, 'email')?.value).toBe('emmanueltosin3017@gmail.com')
    expect(t.say[0]).toMatch(/phone number.*email address|email address.*phone number/)
    expect(t.asking?.key).toBe('address')
  })
})
