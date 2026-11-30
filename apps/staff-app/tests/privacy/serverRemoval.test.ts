// The server removes private details with the browser's own rules (server/privateDetails.ts), so a
// careful browser's message is sent on exactly as it was. No services are called.
import { describe, expect, it } from 'vitest'
import type { AssistedRequest, FieldValue } from '../../src/types'
import { aiPayload, hideNumbers } from '../../src/features/assistant/interpret'
import { digitWords, redact } from '../../src/features/assistant/understand'
import * as handedOn from '../../src/features/privacy/removal.js'
import { forModel, hideNumbers as serverHideNumbers } from '../../server/privateDetails'

const v = (value: string): FieldValue => ({ value, source: 'customer', at: 1 })
const request = {
  workflowId: 'txn-complaint',
  phase: 'ask',
  asking: { key: 'email', mode: 'ask' },
  chat: [
    { id: 1, from: 'assistant', text: 'Okay, I’ve noted your account number, ending in 4302.', at: 1 },
    { id: 2, from: 'assistant', text: 'Is the best number to reach you 0902 044 5004?', at: 2 },
  ],
  values: {
    customerName: v('Oyerinde Emmanuel'),
    amount: v('250000'),
    txnDate: v('2026-11-20'),
    complaintType: v('Debited twice'),
    phone: v('0902 044 5004'),
    accountNumber: v('0100984302'),
    address: v('27 Ojodu Bridge, Abeokuta'),
    email: { value: '', source: 'customer', skipped: true, at: 1 },
    description: v('I sent 250,000 naira yesterday and I was debited twice.'),
  },
} as unknown as AssistedRequest

const SAID = [
  'my BVN is 22123456789 and my account is 0100 984302',
  'zero one zero zero nine eight four three zero two',
  'the otp they sent me is 482913, and I have one problem',
  'card 4111 1111 1111 1111, call 0803 123 4567',
  'It was 50,000 naira on the 3rd of October, oh and my email is ada at gmail dot com',
  'my pin na 1234',
]

describe('the server’s removal', () => {
  it('is the browser’s own: the same functions, handed on', () => {
    expect(handedOn.redact).toBe(redact)
    expect(handedOn.digitWords).toBe(digitWords)
    // What removal.d.ts says they take and return is what they do.
    const same: typeof redact = handedOn.redact
    const words: typeof digitWords = handedOn.digitWords
    expect(same('the OTP is 482913')).toEqual(redact('the OTP is 482913'))
    expect(words('double six')).toBe('66')
  })

  it('hides long numbers exactly as the browser does', () => {
    for (const text of [...SAID, 'ref 12345678', '+234 803 123 4567', '2026-11-20', '1234567']) expect(serverHideNumbers(text)).toBe(hideNumbers(text))
  })

  it('sends on a careful browser’s message unchanged', () => {
    for (const text of SAID) {
      const fromBrowser = JSON.parse(JSON.stringify(aiPayload(request, text))) as unknown
      expect(forModel(fromBrowser)).toEqual(fromBrowser)
    }
  })

  it('and removes what a browser that did nothing left in', () => {
    const careful = aiPayload(request, SAID[0])
    const known = Object.fromEntries(Object.entries(request.values).filter(([key, value]) => key !== 'description' && value.value).map(([key, value]) => [key, value.value]))
    const out = forModel({ context: { ...careful.context, known, assistant: request.chat.map((m) => m.text) }, text: SAID[0] })!
    expect(out.text).toBe(careful.text)
    expect(out.context.assistant).toEqual(careful.context.assistant)
    const { email: _skipped, ...given } = careful.context.known
    expect(out.context.known).toEqual(given)
  })
})
