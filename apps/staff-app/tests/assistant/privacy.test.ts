// What leaves the laptop, and what is kept on it. No services are called.
import { describe, expect, it } from 'vitest'
import type { AssistedRequest, FieldValue } from '../../src/types'
import { keepable } from '../../src/features/voice/keepable'
import { aiPayload } from '../../src/features/assistant/interpret'
import { redact } from '../../src/features/assistant/understand'

const v = (value: string): FieldValue => ({ value, source: 'customer', at: 1 })
const request = {
  phase: 'ask',
  asking: { key: 'email', mode: 'ask' },
  chat: [{ id: 1, from: 'assistant', text: 'Okay, I’ve noted 0100984302.', at: 1 }],
  values: {
    customerName: v('Oyerinde Emmanuel'),
    amount: v('250000'),
    phone: v('0902 044 5004'),
    accountNumber: v('0100984302'),
    address: v('27 Ojodu Bridge, Abeokuta'),
    email: { value: '', source: 'customer', skipped: true, at: 1 },
  },
} as unknown as AssistedRequest

describe('redaction', () => {
  it('keeps phone numbers and account numbers, removes BVN/NIN, cards and secrets', () => {
    expect(redact('call me on 0803 123 4567').removed).toBe(0)
    expect(redact('account 0123456789').removed).toBe(0)
    expect(redact('my NIN is 12345678901').removed).toBe(1)
    expect(redact('card 4111 1111 1111 1111').removed).toBe(1)
    expect(redact('the OTP is 482913').removed).toBe(1)
  })
  it('catches the same numbers said as words, and leaves a spoken phone number alone', () => {
    expect(redact('my NIN is one two three four five six seven eight nine zero one').removed).toBe(1)
    const phone = redact('zero eight zero three one two three four five six seven')
    expect(phone.removed).toBe(0)
    expect(phone.text).toBe('zero eight zero three one two three four five six seven')
  })
})

describe('what the AI is sent', () => {
  it('redacts, hides long numbers, and sends only that private details were given', () => {
    const { context, text } = aiPayload(request, 'my BVN is 22123456789 and my account is 0100 984302')
    expect(text).not.toMatch(/22123456789/)
    expect(text).not.toMatch(/0100\s?984302/)
    expect(context.known).toMatchObject({ customerName: 'Oyerinde Emmanuel', amount: '250000', phone: '(given)', accountNumber: '(given)', address: '(given)', email: '(not provided)' })
    expect(JSON.stringify(context)).not.toMatch(/0100984302|5004|Ojodu/)
  })
  it('hides numbers said as words too', () => {
    expect(aiPayload(request, 'zero one zero zero nine eight four three zero two').text).toBe('[number]')
  })
})

describe('voice lines saved on the laptop', () => {
  it('never keeps a line with any part of the customer’s name or details', () => {
    expect(keepable('Nice to meet you, Emmanuel.', request)).toBe(false)
    expect(keepable('Okay, I’ve noted your address. Thank you.', request)).toBe(true)
    expect(keepable('And what’s your home address?', request)).toBe(true)
    expect(keepable('Okay, I’ve noted 0100984302.', request)).toBe(false)
  })
})
