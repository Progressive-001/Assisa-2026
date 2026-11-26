// Conversation like with a person: off-script answers, not understanding, handoffs, failures.
// No services are called; where the AI takes part, its answer is written out by hand.
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AssistedRequest, FieldValue } from '../../src/types'
import { nextStep, respond, safeReply } from '../../src/features/assistant/agent'
import { interpret, understandingBack, type Interpretation } from '../../src/features/assistant/interpret'

const v = (value: string): FieldValue => ({ value, source: 'customer', at: 1 })
const req = (phase: AssistedRequest['phase'], values: AssistedRequest['values'], asking: AssistedRequest['asking'] = null) =>
  ({ phase, values, asking, chat: [] }) as unknown as AssistedRequest
const ai = (o: Partial<Interpretation>): Interpretation => ({ intent: 'answer', details: [], ask_for: [], declined: [], story: null, other_service: null, reply: null, ...o })
const name = { customerName: v('Oyerinde Emmanuel') }
const asking = (key: string) => ({ key, mode: 'ask' as const })

describe('"Yes, I have it"', () => {
  it('to "Do you have the reference?" asks them to read it out (rules alone)', () => {
    const t = respond(req('ask', name, asking('txnRef')), 'Yes, I have it.')
    expect(t.say.at(-1)).toMatch(/Please read it out/)
    expect(t.asking).toMatchObject({ key: 'txnRef', tries: 0 })
    expect(t.values ?? []).toHaveLength(0)
  })
  it('to "Do you have an email?" asks for it (with the AI)', () => {
    const t = respond(req('ask', name, asking('email')), 'Yes o, I get one', ai({ intent: 'yes' }))
    expect(t.say.at(-1)).toMatch(/What’s your email address/)
  })
  it('then the reference itself is taken', () => {
    const t = respond(req('ask', name, { key: 'txnRef', mode: 'ask', tries: 0 }), 'It is FT 2345 678')
    expect(t.values?.[0]?.value.value).toBe('FT2345678')
  })
})

describe('off-script moments', () => {
  it('a question is answered with the AI’s reply, and Assisa stays on the same question', () => {
    const reply = 'The bank’s complaint form asks for it so the bank can follow up with you. What’s your home address?'
    const t = respond(req('ask', name, asking('address')), 'Why do you need my address?', ai({ intent: 'question', reply }))
    expect(t.say.at(-1)).toBe(reply)
    expect(t.asking?.key).toBe('address')
  })
  it('a reply without a question gets the question added', () => {
    const t = respond(req('ask', name, asking('amount')), 'Hmm, let me think', ai({ intent: 'smalltalk', reply: 'Take your time.' }))
    expect(t.say.at(-1)).toBe('Take your time. How much money was it, in naira?')
  })
  it('an unsafe reply is never said: the rules answer instead', () => {
    for (const reply of ['Please confirm your BVN so I can check.', 'Call 08031234567 for help.', 'Don’t worry, you will get your money back within 24 hours.']) {
      expect(safeReply(reply)).toBeUndefined()
      const t = respond(req('ask', name, asking('amount')), 'what?', ai({ intent: 'question', reply }))
      expect(t.say.join(' ')).not.toContain(reply)
    }
  })
  it('a greeting during the story gets a natural reply, back to the story', () => {
    const t = respond(req('story', name), 'Good afternoon ma', ai({ intent: 'smalltalk', reply: 'Good afternoon to you too! What can I help you with today?' }))
    expect(t.say.at(-1)).toMatch(/What can I help you with today/)
    expect(t.values ?? []).toHaveLength(0)
  })
})

describe('when the customer doesn’t understand', () => {
  it('asks again in simpler words', () => {
    const t = respond(req('ask', name, asking('channel')), 'I don’t understand')
    expect(t.say.at(-1)).toMatch(/let me put it another way/)
    expect(t.say.at(-1)).toMatch(/mobile app.*USSD.*ATM/)
  })
  it('after two misses, offers the buttons or the staff member', () => {
    const t = respond(req('ask', name, { key: 'channel', mode: 'ask', tries: 1 }), 'blue')
    expect(t.say.at(-1)).toMatch(/staff member can fill it in/)
  })
})

describe('handoffs and other requests', () => {
  it('the paper form ends the chat for staff', () => {
    expect(respond(req('greet', {}), 'I’d rather use the paper form').phase).toBe('closed')
  })
  it('"staff will type for me" is staff-assisted', () => {
    expect(respond(req('greet', {}), 'Staff will type for me').notice).toBe('staff-assisted')
  })
  it('another service is passed to staff, and the complaint offered', () => {
    const t = respond(req('story', name), 'I want to renew my ATM card')
    expect(t.phase).toBe('other')
    expect(t.otherService).toBeTruthy()
  })
})

describe('several things at once', () => {
  it('two details stated together are both noted, and the question asked again', () => {
    const t = respond(req('ask', name, asking('amount')), 'my phone number is 0803 123 4567 and my email is ada at gmail dot com')
    expect(t.values?.map((u) => u.key).sort()).toEqual(['email', 'phone'])
    expect(t.asking?.key).toBe('amount')
  })
})

describe('the workflow decides the questions', () => {
  it('asks in the workflow’s order, skipping what is known', () => {
    // The paper form's order: the customer's details first, then what happened, then the rest.
    expect(nextStep(name).asking?.key).toBe('accountNumber')
    const details = { ...name, accountNumber: v('0123456789'), phone: v('0803 123 4567'), email: v('ade@example.com'), address: v('12 Allen Avenue, Ikeja') }
    expect(nextStep(details).phase).toBe('story')
    expect(nextStep({ ...details, complaintType: v('Debited twice'), amount: v('5000') }).asking?.key).toBe('txnDate')
  })
})

describe('when the network or the AI fails', () => {
  // (A failure rests the service for a while: each test starts with nothing having failed.)
  afterEach(() => {
    vi.unstubAllGlobals()
    understandingBack()
  })
  it('interpret() gives nothing, and Assisa carries on with her rules', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    const request = req('ask', name, asking('amount'))
    const reading = await interpret(request, '50k')
    expect(reading).toBeUndefined()
    expect(respond(request, '50k', reading).values?.[0]?.value.value).toBe('50000')
  })
  it('an error from the service gives nothing either', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: 'x', status: 429 }), { status: 429 })))
    expect(await interpret(req('ask', name, asking('amount')), '50k')).toBeUndefined()
  })
})

describe('a question that cannot be read has a way out', () => {
  // The home address at /try: the customer kept giving a one-word answer that the rules won't take,
  // and Assisa kept saying she was having trouble with it. The conversation had no way on: the same
  // two lines, for as long as the customer was willing to repeat themselves.
  it('after asking again twice, the detail is left for the staff member and the form moves on', () => {
    let r = req('ask', { ...name, phone: v('0809 555 0142') }, asking('address'))
    const lines: string[] = []
    for (let said = 0; said < 3; said++) {
      const t = respond(r, 'Enugu')
      lines.push(t.say.at(-1) ?? '')
      r = { ...r, phase: t.phase ?? r.phase, asking: t.asking ?? r.asking, values: { ...r.values, ...Object.fromEntries((t.values ?? []).map((u) => [u.key, u.value])) } } as AssistedRequest
    }
    // The last answer is not another "having trouble": it lets the question go.
    expect(lines.at(-1)).not.toMatch(/having trouble/)
    expect(r.asking?.key).not.toBe('address')
  })
  it('what it was left as: a skipped detail, not a guessed one', () => {
    const r = req('ask', { ...name }, { key: 'address', mode: 'ask', tries: 2 })
    // One word, shorter than an address, and nothing else: not something to write on the form.
    const t = respond(r, 'Enugu')
    expect(t.values?.[0]).toMatchObject({ key: 'address', value: { value: '', skipped: true } })
  })
})
