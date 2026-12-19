// A PIN, an OTP, a card's security code or a password never stays in what the customer said: not
// in the chat, not in what is saved, not in what the AI is sent. However it is said (the code after
// the word or before it, English or Pidgin, digits or words), it is taken out, and Assisa says once,
// kindly, that she never needs it. Ordinary amounts, dates, account and phone numbers are left alone
// (audit, 25 Nov 2026: "My pin number is 1234", "my pin na 1234", "the otp they sent me is 456789"
// and "cvv 123" all got through).
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AssistedRequest, FieldValue } from '../../src/types'
import { respond } from '../../src/features/assistant/agent'
import { aiPayload } from '../../src/features/assistant/interpret'
import { redact } from '../../src/features/assistant/understand'
import { applyTurn } from '../../src/features/request/requestOps'
import { speaking } from '../../src/features/language/lines'
import { EN } from '../../src/features/language/lines/en'
import { PCM } from '../../src/features/language/lines/pcm'

const v = (value: string): FieldValue => ({ value, source: 'customer', at: 1 })
const req = (phase: AssistedRequest['phase'], over: Partial<AssistedRequest> = {}) =>
  ({ phase, values: { customerName: v('Ada Eze') }, asking: null, chat: [], audit: [], quarantined: 0, version: 1, confirmedVersion: null, identity: { state: 'verified' }, ...over }) as unknown as AssistedRequest

/** What was said, and the secret digits that must not survive. */
const SECRETS: [string, string][] = [
  // The audit's four
  ['My pin number is 1234', '1234'],
  ['my pin na 1234', '1234'],
  ['the otp they sent me is 456789', '456789'],
  ['cvv 123', '123'],
  // The code after the word
  ['My PIN is 1234', '1234'],
  ['my pin: 1234', '1234'],
  ['My ATM pin for the card is 1234', '1234'],
  ['my pin number na 1234', '1234'],
  ['pin 1 2 3 4', '1 2 3 4'],
  ['The OTP is 482913', '482913'],
  ['otp code 456789', '456789'],
  ['The OTP that they sent to me on my phone is 456789', '456789'],
  ['the otp wey dem send me na 456789', '456789'],
  ['The code they sent me is 456789', '456789'],
  ['My CVV is 123', '123'],
  ['my cvc is 456', '456'],
  ['CVV2: 123', '123'],
  ['the security code is 123', '123'],
  ['My one time password is 456789', '456789'],
  ['one-time password 456789', '456789'],
  ['my token is 12345678', '12345678'],
  ['my password is 4321', '4321'],
  ['my passcode is 9876', '9876'],
  // The code before the word
  ['1234 is my pin', '1234'],
  ['1234 na my pin', '1234'],
  ['na 1234 be my pin', '1234'],
  ['I used 1234 as my pin', '1234'],
  ['456789 was the otp', '456789'],
  ['123 is the cvv', '123'],
  ['4321, that’s my ATM pin', '4321'],
]

/** Said as words: the digits must not come back as digits either. */
const SPOKEN: [string, RegExp][] = [
  ['my ATM pin is one two three four', /1\s?2\s?3\s?4|one two three four/i],
  ['the otp they sent me is four five six seven eight nine', /4\s?5\s?6\s?7\s?8\s?9|four five six/i],
  ['my cvv na one two three', /\b1\s?2\s?3\b|one two three/i],
]

/** Ordinary details that sit near those words: nothing is taken out. */
const KEPT = [
  'I forgot my PIN and 5,000 naira was taken',
  'I entered my PIN and ₦5000 left my account',
  'I entered my pin and 5000 was deducted',
  'I put in my PIN, then 45000 left my account',
  'The OTP came on 12/10/2025',
  'I changed my PIN on 12 October 2025',
  'My password stopped working on 3 March 2025',
  'My PIN was blocked, call me on 0803 123 4567',
  'My pin is not working and my account number is 0123456789',
  'I did not get the OTP for the 50000 transfer',
  'I used my token to send 20000',
  'No OTP came, but 150000 was debited',
  'They debited 1234 naira twice',
  '5000 is the amount',
  '5000 was the amount, and I never shared my PIN',
  'The amount is 45000',
  'I never gave anybody my PIN or OTP',
  'My account number is 0123456789',
  'Call me on 0803 123 4567',
  'It happened on 24 October 2025 at the ATM',
]

describe('PINs, OTPs, card security codes and passwords are taken out', () => {
  it.each(SECRETS)('“%s”', (said, secret) => {
    const clean = redact(said)
    expect(clean.removed).toBeGreaterThan(0)
    expect(clean.kinds).toContain('PIN or code')
    expect(clean.text).not.toContain(secret)
    expect(clean.text.replace(/\D/g, '')).toBe('')
  })
  it.each(SPOKEN)('said in words: “%s”', (said, secret) => {
    const clean = redact(said)
    expect(clean.removed).toBeGreaterThan(0)
    expect(clean.text).not.toMatch(secret)
  })
  it('only the secret goes: the rest of the sentence stays', () => {
    const clean = redact('My pin number is 1234 and they took 5000 naira on 24 October 2025')
    expect(clean.text).not.toContain('1234')
    expect(clean.text).toContain('they took 5000 naira on 24 October 2025')
    expect(clean.removed).toBe(1)
  })
})

describe('ordinary amounts, dates, account and phone numbers are left alone', () => {
  it.each(KEPT)('“%s”', (said) => {
    const clean = redact(said)
    expect(clean.removed).toBe(0)
    expect(clean.text).toBe(said)
  })
})

/** Everything that is held, as text, without the times: a clock's digits are not the customer's, and
 *  a time such as 1797603123417 has "1234" in it (this test failed in CI at that very millisecond). */
const held = (kept: unknown) => JSON.stringify(kept, (key, value) => (key === 'at' ? undefined : value))

describe('nothing after the redaction ever sees the secret', () => {
  const story = 'Somebody took money from my account. My pin number is 1234 and the otp they sent me is 456789'
  afterEach(() => vi.useRealTimers())
  it('the chat, the story that is saved and the audit note have no trace of it', () => {
    const before = req('story')
    const turn = respond(before, story)
    expect(turn.customerText).not.toMatch(/1234|456789/)
    expect(turn.removed).toMatchObject({ count: 2, kinds: ['PIN or code'] })
    const after = applyTurn(before, turn)
    expect(held(after)).not.toMatch(/1234|456789/)
    expect(after.quarantined).toBe(2)
  })
  it('is not fooled by a clock whose digits hold the same numbers', () => {
    vi.useFakeTimers()
    vi.setSystemTime(1797603123417)
    const before = req('story')
    const after = applyTurn(before, respond(before, story))
    // The time is kept as it is, and it is the only place those digits are.
    expect(JSON.stringify(after)).toContain('1797603123417')
    expect(held(after)).not.toMatch(/1234|456789/)
  })
  it('the AI is sent none of it', () => {
    const sent = aiPayload(req('story'), story)
    expect(held(sent)).not.toMatch(/1234|456789/)
    for (const [said, secret] of SECRETS) expect(aiPayload(req('story'), said).text, said).not.toContain(secret)
  })
  it('an amount beside it is still read as the amount', () => {
    const turn = respond(req('ask', { asking: { key: 'amount', mode: 'ask' } }), 'It was 5000 naira. My pin is 1234')
    expect(turn.values?.find((u) => u.key === 'amount')?.value.value).toBe('5000')
    expect(turn.customerText).not.toContain('1234')
  })
})

describe('Assisa says once, kindly, that she never needs it', () => {
  it('the first time: she says so, and carries on', () => {
    const turn = respond(req('ask', { asking: { key: 'amount', mode: 'ask' } }), 'My pin number is 1234')
    expect(turn.say[0]).toBe(EN.secretNeverNeeded)
    expect(turn.say.filter((s) => s === EN.secretNeverNeeded)).toHaveLength(1)
    expect(turn.say.length).toBeGreaterThan(1)
    expect(EN.secretNeverNeeded).toMatch(/never need/)
    expect(EN.secretNeverNeeded).not.toMatch(/\bAI\b|\d/)
  })
  it('a second time in the same conversation: taken out again, but she does not repeat herself', () => {
    const first = req('ask', { asking: { key: 'amount', mode: 'ask' } })
    const after = applyTurn(first, respond(first, 'My pin number is 1234'))
    const again = respond(after, 'the otp they sent me is 456789')
    expect(again.customerText).not.toContain('456789')
    expect(again.removed?.count).toBe(1)
    expect(again.say).not.toContain(EN.secretNeverNeeded)
    expect(again.say).not.toContain(EN.sensitive)
  })
  it('in Pidgin, she says it in Pidgin', () => {
    const turn = speaking('pcm', () => respond(req('ask', { asking: { key: 'amount', mode: 'ask' }, language: 'pcm' }), 'my pin na 1234'))
    expect(turn.say[0]).toBe(PCM.secretNeverNeeded)
    expect(turn.customerText).not.toContain('1234')
    expect(PCM.secretNeverNeeded).not.toMatch(/\bAI\b|\d/)
  })
  it('a BVN or a card number still gets the line it always had, in the conversation’s language', () => {
    expect(respond(req('ask', { asking: { key: 'amount', mode: 'ask' } }), 'my BVN is 22123456789').say[0]).toBe(EN.sensitive)
    const pcm = speaking('pcm', () => respond(req('ask', { asking: { key: 'amount', mode: 'ask' }, language: 'pcm' }), 'my BVN na 22123456789'))
    expect(pcm.say[0]).toBe(PCM.sensitive)
  })
})
