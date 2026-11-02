// Conversation scenarios for the engine (agent.ts). No services are called: where the AI is part of
// a scenario, its interpretation is written out by hand, so these run free and the same every time.
import { describe, expect, it } from 'vitest'
import type { AssistedRequest, FieldValue } from '../../src/types'
import { micAllowed, opening, readback, respond, swapPair } from '../../src/features/assistant/agent'
import type { Interpretation } from '../../src/features/assistant/interpret'

const v = (value: string, at = 1): FieldValue => ({ value, source: 'customer', at })
const req = (phase: AssistedRequest['phase'], values: AssistedRequest['values'], asking: AssistedRequest['asking'] = null) =>
  ({ phase, values, asking, chat: [] }) as unknown as AssistedRequest
const ai = (o: Partial<Interpretation>): Interpretation => ({ intent: 'answer', details: [], ask_for: [], declined: [], story: null, other_service: null, ...o })
const valueOf = (turn: ReturnType<typeof respond>, key: string) => turn.values?.find((u) => u.key === key)?.value

const oye = { customerName: v('Oyebamide Boluwatife') }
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
  address: v('27, Olumorefẹdayo Estate, Ojodu Bridge, Abeokuta'),
  accountNumber: v('0100984302'),
}

describe('opening', () => {
  it('is one short message that says Assisa is a digital assistant', () => {
    const o = opening()
    expect(o.say).toHaveLength(1)
    expect(o.say[0]).toMatch(/digital assistant/)
  })
  it('gives the safety notice after the customer chooses, then asks the name', () => {
    const t = respond(req('greet', {}), 'Speak')
    expect(t.say[1]).toMatch(/never share your PIN/)
    expect(t.say[2]).toMatch(/name/)
  })
})

describe('everything at once', () => {
  it('takes the type, amount and day from the story and asks only for what is missing', () => {
    const t = respond(req('story', oye), 'I sent 5,000 naira by transfer yesterday but it never arrived')
    expect(valueOf(t, 'amount')?.value).toBe('5000')
    expect(valueOf(t, 'complaintType')?.value).toBe('Transfer not received')
    expect(t.asking?.key).not.toBe('amount')
  })
  it('a greeting or a bare name is not a story', () => {
    expect(respond(req('story', oye), 'Hello madam, good afternoon').values ?? []).toHaveLength(0)
    expect(respond(req('story', oye), 'My name is Oyebamide Boluwatife').values ?? []).toHaveLength(0)
  })
})

describe('corrections', () => {
  it('"No, my name is …" during the identity check fixes the full name', () => {
    const t = respond(req('identity', { customerName: v('Emmanuel Oyerinde') }), 'No, my name is Emmanuel Oyerinde Oluwatosin')
    expect(valueOf(t, 'customerName')?.value).toBe('Emmanuel Oyerinde Oluwatosin')
  })
  it('a name stated during the story, with no "no", is a correction, not the story', () => {
    const t = respond(req('story', oye), 'My name is Oyebamide Boluwatife Ezekiel, not.')
    expect(t.values).toHaveLength(1)
    expect(valueOf(t, 'customerName')?.value).toBe('Oyebamide Boluwatife Ezekiel')
  })
  it('"wait, the amount is 45,000" while asked the date fixes the amount and asks the date again', () => {
    const t = respond(req('ask', { ...oye, amount: v('50000') }, { key: 'txnDate', mode: 'ask' }), 'Wait, I made a mistake, the amount is 45,000 naira')
    expect(valueOf(t, 'amount')?.value).toBe('45000')
    expect(t.asking?.key).toBe('txnDate')
  })
  it('"my third name is Oluwatosin" adds to the name', () => {
    const t = respond(req('ask', { customerName: v('Oyerinde Emmanuel') }, { key: 'email', mode: 'ask' }), 'And, and my third name is Oluwatosin.')
    expect(valueOf(t, 'customerName')?.value).toBe('Oyerinde Emmanuel Oluwatosin')
    expect(t.asking?.key).toBe('email')
  })
  it('a letter that appears twice is asked about, not guessed', () => {
    const t = respond(req('story', { customerName: v('Emmanuel Oyerynde') }), 'it is I not Y')
    expect(t.asking?.key).toBe('customerName')
  })
  it('a skipped detail can be given later', () => {
    const noEmail = { ...oye, email: { value: '', source: 'customer' as const, skipped: true, at: 2 } }
    const t = respond(req('ask', noEmail, { key: 'address', mode: 'ask' }), 'I have, I have, I have. I have an email address.')
    expect(t.asking?.key).toBe('email')
    expect(t.values ?? []).toHaveLength(0)
  })
  it('swapPair reads "X, not Y" both ways', () => {
    expect(swapPair('it is R, not Y')).toEqual({ good: 'R', bad: 'Y' })
    expect(swapPair('not Tosin, Oluwatosin')).toEqual({ good: 'Oluwatosin', bad: 'Tosin' })
  })
})

describe('Nigerian English and Pidgin', () => {
  it('reads a spoken reference, and "I don’t have one" stays a decline', () => {
    expect(valueOf(respond(req('ask', oye, { key: 'txnRef', mode: 'ask' }), 'R F six six seven eight nine six eight.'), 'txnRef')?.value).toBe('RF6678968')
    expect(valueOf(respond(req('ask', oye, { key: 'txnRef', mode: 'ask' }), 'I don’t have one'), 'txnRef')?.skipped).toBe(true)
  })
  it('reads "double one" in a phone number', () => {
    expect(valueOf(respond(req('ask', oye, { key: 'phone', mode: 'ask' }), 'zero eight zero three double one two three four five six'), 'phone')?.value).toBe('0803 112 3456')
  })
  it('AI: "I no get am" declines, "e correct" confirms', () => {
    expect(valueOf(respond(req('ask', oye, { key: 'txnRef', mode: 'ask' }), 'I no get am', ai({ intent: 'decline', declined: ['txnRef'] })), 'txnRef')?.skipped).toBe(true)
    expect(respond(req('readback', full), 'e correct', ai({ intent: 'yes' })).confirm).toBe(true)
  })
})

describe('AI output is a candidate, never a fact', () => {
  it('an amount that was never said is refused', () => {
    const t = respond(req('ask', oye, { key: 'amount', mode: 'ask' }), 'I am not sure, let me check', ai({ details: [{ field: 'amount', value: '50,000', is_correction: false }] }))
    expect(t.values ?? []).toHaveLength(0)
  })
  it('a name that was never said is refused', () => {
    const t = respond(req('story', oye), 'Someone took money from my account', ai({ intent: 'story', details: [{ field: 'customerName', value: 'John Smith', is_correction: true }], story: 'Someone took money from my account.' }))
    expect(valueOf(t, 'customerName')).toBeUndefined()
  })
  it('a day that isn’t in the customer’s words is refused', () => {
    const t = respond(req('ask', oye, { key: 'txnDate', mode: 'ask' }), 'I can’t remember the day', ai({ details: [{ field: 'txnDate', value: 'yesterday', is_correction: false }] }))
    expect(valueOf(t, 'txnDate')).toBeUndefined()
  })
  it('a choice only the AI reads that way is checked with the customer first', () => {
    const t = respond(req('ask', oye, { key: 'complaintType', mode: 'ask' }), 'e get as e be with that transfer to my sister', ai({ details: [{ field: 'complaintType', value: 'Transfer not received', is_correction: false }] }))
    expect(t.asking).toMatchObject({ key: 'complaintType', mode: 'check' })
    expect(t.say.at(-1)).toMatch(/Just to (be|make) sure/)
    expect(valueOf(t, 'complaintType')?.source).toBe('ai-inferred')
  })
  it('a different value the AI reads does not overwrite a detail without the customer meaning to correct it', () => {
    const t = respond(
      req('ask', { ...oye, amount: v('50000') }, { key: 'txnDate', mode: 'ask' }),
      'It was 45,000 I sent yesterday',
      ai({ details: [{ field: 'amount', value: '45,000', is_correction: false }, { field: 'txnDate', value: 'yesterday', is_correction: false }] }),
    )
    expect(valueOf(t, 'amount')).toBeUndefined()
    expect(valueOf(t, 'txnDate')).toBeDefined()
  })
  it('a correction the customer means, with evidence, is applied', () => {
    const t = respond(req('story', { customerName: v('Emmanuel Oyerynde') }), 'it is R not Y', ai({ intent: 'correction', details: [{ field: 'customerName', value: 'Emmanuel Oyerinde', is_correction: true }] }))
    expect(valueOf(t, 'customerName')?.value).toBe('Emmanuel Oyerinde')
  })
  it('when the AI can’t tell, the rules still work', () => {
    expect(valueOf(respond(req('ask', oye, { key: 'amount', mode: 'ask' }), '50k', ai({ intent: 'unclear' })), 'amount')?.value).toBe('50000')
  })
  it('the AI’s tidied story is marked as AI, with the customer’s own words kept beside it', () => {
    const said = 'Dem remove 20k from my account yesterday for POS'
    const t = respond(req('story', oye), said, ai({ intent: 'story', story: 'They removed 20,000 naira from my account yesterday at a POS.' }))
    expect(valueOf(t, 'description')).toMatchObject({ source: 'ai-inferred', heard: said })
  })
})

describe('privacy when speaking in a branch', () => {
  it('the read-back masks the account and phone numbers and leaves the address on screen', () => {
    const line = readback(full).say[0]
    expect(line).not.toContain('0100984302')
    expect(line).not.toContain('0902 044')
    expect(line).toMatch(/account number ends in 4302/)
    expect(line).toMatch(/phone number ends in 5004/)
    expect(line).not.toMatch(/Olumoref/)
    expect(line).toMatch(/home address on the screen/)
  })
  it('noting an account number does not say it in full', () => {
    const t = respond(req('ask', oye, { key: 'accountNumber', mode: 'ask' }), '0100 984302.')
    expect(valueOf(t, 'accountNumber')?.value).toBe('0100984302')
    expect(t.say.join(' ')).not.toContain('0100984302')
    expect(t.say.join(' ')).toMatch(/ending in 4302/)
  })
  it('the microphone is off during the bank’s identity check', () => {
    expect(micAllowed('identity')).toBe(false)
    expect(micAllowed('story')).toBe(true)
  })
})

describe('sensitive values', () => {
  it('a BVN typed or said as words is removed before anything reads it', () => {
    for (const said of ['my BVN is 22123456789', 'my BVN is two two one two three four five six seven eight nine']) {
      const t = respond(req('story', oye), said)
      expect(t.removed?.count).toBeGreaterThan(0)
      expect(t.customerText).not.toMatch(/22123456789|two two one two/)
    }
  })
  it('a PIN said as words is removed', () => {
    expect(respond(req('story', oye), 'my pin is one two three four').removed?.count).toBe(1)
  })
})
