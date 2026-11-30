// Answers must agree (the user's voice test, 9 Nov 2026): "I made a transfer… it didn't go through",
// then "ATM debited, no cash", then "Mobile app" were all written down without a word. Assisa now
// says what doesn't fit and asks which one is right. Also: "block my card" said back as "block
// your card", and no "Sorry, I didn't catch that" for a word or two of noise before the customer
// has spoken. Rules only, so it runs free; the AI is mocked as an Interpretation where it matters.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import type { AssistedRequest, FieldValue } from '../../src/types'
import { applyIdentity, applyTurn } from '../../src/features/request/requestOps'
import { heardNothing, nextStep, opening, quickReplies, readback, readbackCard, respond, safeReply } from '../../src/features/assistant/agent'
import { choicesSaid } from '../../src/features/assistant/choicesSaid'
import { clashIn } from '../../src/features/assistant/agree'
import { toCustomer } from '../../src/features/assistant/answers'
import { understand } from '../../src/features/assistant/understand'
import type { Interpretation } from '../../src/features/assistant/interpret'
import { speaking } from '../../src/features/language/lines'
import { WORKFLOW } from '../../src/data/workflow'
import { instructionsFor } from '../../server/understand'

// The test was on Monday 9 November 2026: "yesterday" is Sunday 8 November.
beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 10, 9, 10, 0))
})
afterAll(() => vi.useRealTimers())

const v = (value: string, at = 1): FieldValue => ({ value, source: 'customer', at })
const req = (phase: AssistedRequest['phase'], values: AssistedRequest['values'], asking: AssistedRequest['asking'] = null, language?: 'pcm') =>
  ({ phase, values, asking, chat: [], language }) as unknown as AssistedRequest
const ai = (o: Partial<Interpretation>): Interpretation => ({ intent: 'answer', details: [], ask_for: [], declined: [], story: null, other_service: null, reply: null, ...o })
const valueOf = (t: ReturnType<typeof respond>, key: string) => t.values?.find((u) => u.key === key)?.value.value
const said = (t: { say: string[] }) => t.say.join(' ')
const spoken = { spoken: true }

function newRequest(language?: 'pcm'): AssistedRequest {
  const blank = {
    id: 'AR-TEST', workflowId: 'txn-complaint', language, branch: 'Yaba Branch', staffName: 'A. Johnson', createdAt: 0, status: 'draft', phase: 'greet', asking: null, chat: [],
    notice: null, identity: { state: 'not-checked' }, narrative: '', quarantined: 0, values: {}, version: 0, confirmedVersion: null, handoff: 'sandbox', idempotencyKey: 'k', audit: [],
  } as unknown as AssistedRequest
  return speaking(language, () => applyTurn(blank, opening()))
}

/** Everything Assisa said since the customer last spoke. */
const lastSaid = (r: AssistedRequest) => {
  const i = r.chat.map((m) => m.from).lastIndexOf('customer')
  return r.chat.slice(i + 1).filter((m) => m.from === 'assistant').map((m) => m.text).join(' ')
}

const ATM_CLASH = 'You said it was a transfer, but “ATM debited, no cash” is for cash that an ATM didn’t pay out. Which one is right?'

describe('the whole conversation from the voice test', () => {
  /** Up to the story and Assisa's question about what happened. */
  function start() {
    let r = newRequest()
    const say = (text: string) => {
      r = applyTurn(r, respond(r, text, undefined, spoken))
      return lastSaid(r)
    }
    say('Speak')
    say('Emmanuel')
    say('Yes')
    r = applyIdentity(r, 'verified', 'IDV-test')
    // The form's order: the customer's details first.
    say('0123456789')
    say('08031234567')
    say('No')
    say('12 Allen Avenue, Ikeja, Lagos')
    expect(r.phase).toBe('story')
    // "Didn't go through": most likely a transfer that didn't reach the person, but did the money
    // leave? Checked, never written in as said.
    const story = say('So I made a transfer of 50,000 naira and it didn’t go through.')
    expect(story).toContain('So far I have: ₦50,000')
    expect(story).toContain('Just to make sure I understand: the money left your account, but the person you sent it to hasn’t received it. Is that right?')
    expect(r.values.txnType?.value).toBe('Transfer')
    expect(r.values.complaintType).toMatchObject({ value: 'Transfer not received', source: 'ai-inferred' })
    // The answer that doesn't fit the transfer: not noted, asked about.
    const clash = say('ATM debited, no cash.')
    expect(clash).toBe(ATM_CLASH)
    expect(clash).not.toContain('noted')
    expect(clash).not.toContain('corrected')
    expect(r.asking).toMatchObject({ key: 'complaintType', mode: 'ask', clash: ['txnType'] })
    // The two choices, as buttons and read aloud.
    expect(quickReplies(r)).toEqual(['ATM debited, no cash', 'A transfer'])
    expect(choicesSaid(r, r.chat.at(-1)!.id)).toBe('Is it ATM debited, no cash; or A transfer?')
    return { get r() { return r }, say }
  }

  /** From the transaction reference to the read-back, the same both ways. */
  function finish(c: ReturnType<typeof start>) {
    expect(c.say('Yes, I have it.')).toContain('Please read it out to me')
    c.say('FT2345678')
    // What they want from the bank is the last box: the read-back follows.
    const back = c.say('Block my card.')
    expect(back).toContain('you’d like the bank to block your card and investigate.')
    return back
  }

  it('the customer meant a transfer: what happened is asked again, and the read-back agrees', () => {
    const c = start()
    expect(c.say('It was a transfer.')).toBe('Thank you. So it was a transfer. Okay, which of these best describes what happened?')
    expect(c.r.values.complaintType?.value).toBeFalsy()
    expect(c.say('Transfer not received')).toContain('I’ve noted Transfer not received')
    expect(c.say('It happened yesterday')).toContain('Sun, 8 Nov 2026')
    expect(c.say('Mobile app.')).toContain('I’ve noted Mobile app')
    const back = finish(c)
    expect(back).toContain('Transfer not received: ₦50,000, on Sun, 8 Nov 2026, mobile app. You’d like the bank to block your card and investigate.')
    const card = Object.fromEntries(readbackCard(c.r.values).map((row) => [row.key, row.display]))
    expect(card).toMatchObject({ complaintType: 'Transfer not received', txnType: 'Transfer', channel: 'Mobile app' })
  })

  it('the customer meant the ATM: the type of transaction is put right, and "Mobile app" is questioned too', () => {
    const c = start()
    expect(c.say('ATM debited, no cash')).toBe('Thank you. So it was an ATM withdrawal. I’ve changed that on the form. And when did this happen?')
    expect(c.r.values.txnType?.value).toBe('ATM withdrawal')
    c.say('It happened yesterday')
    expect(c.say('Mobile app.')).toBe('You said it was on the mobile app, but “ATM debited, no cash” is for cash that an ATM didn’t pay out. Which one is right?')
    expect(c.say('At the ATM')).toBe('Thank you. So it was an ATM withdrawal at an ATM. I’ve changed that on the form. Do you have the transaction reference or session ID? It’s okay if you don’t.')
    finish(c)
    const card = Object.fromEntries(readbackCard(c.r.values).map((row) => [row.key, row.display]))
    expect(card).toMatchObject({ complaintType: 'ATM debited, no cash', txnType: 'ATM withdrawal', channel: 'ATM' })
  })
})

describe('a contradiction is caught and settled', () => {
  const known = { customerName: v('Emmanuel'), accountNumber: v('0123456789'), phone: v('08031234567'), email: v('emmanuel@example.com'), address: v('12 Allen Avenue, Ikeja'), amount: v('50000'), txnDate: v('2026-11-08'), txnType: v('Transfer'), channel: v('Mobile app') }
  const asked = { key: 'complaintType', mode: 'ask' as const }

  it('says plainly what doesn’t fit: the transfer and where it happened', () => {
    const t = respond(req('ask', known, asked), 'ATM debited, no cash')
    expect(said(t)).toBe('You said it was a transfer on the mobile app, but “ATM debited, no cash” is for cash that an ATM didn’t pay out. Which one is right?')
    expect(t.asking).toMatchObject({ key: 'complaintType', clash: ['txnType', 'channel'] })
    expect(quickReplies(req('ask', { ...known, complaintType: v('ATM debited, no cash') }, t.asking))).toEqual(['ATM debited, no cash', 'A transfer on the mobile app'])
  })

  const clashing = { ...known, complaintType: v('ATM debited, no cash') }
  const asking = { key: 'complaintType', mode: 'ask' as const, clash: ['txnType', 'channel'] }

  it('the customer keeps the ATM: the type of transaction and where it happened are put right', () => {
    const t = respond(req('ask', clashing, asking), 'The ATM one')
    expect(valueOf(t, 'txnType')).toBe('ATM withdrawal')
    expect(valueOf(t, 'channel')).toBe('ATM')
    expect(said(t)).toContain('Thank you. So it was an ATM withdrawal at an ATM. I’ve changed that on the form.')
  })

  it('the customer keeps the transfer: what happened is asked again', () => {
    const t = respond(req('ask', clashing, asking), 'A transfer on the mobile app')
    expect(valueOf(t, 'complaintType')).toBe('')
    expect(said(t)).toBe('Thank you. So it was a transfer on the mobile app. Okay, which of these best describes what happened?')
    expect(t.asking).toMatchObject({ key: 'complaintType', mode: 'ask' })
    expect(t.asking?.clash).toBeUndefined()
  })

  it('…or put right at once, when they name what happened instead', () => {
    const t = respond(req('ask', clashing, asking), 'It was a transfer not received')
    expect(valueOf(t, 'complaintType')).toBe('Transfer not received')
    expect(said(t)).toContain('Thank you. So it was a transfer on the mobile app. I’ve changed that on the form.')
  })

  it('…or checked, when their story said a transfer that didn’t go through', () => {
    const story = { ...clashing, description: v('I made a transfer of 50,000 naira and it didn’t go through.') }
    const t = respond(req('ask', story, asking), 'Transfer')
    expect(valueOf(t, 'complaintType')).toBe('Transfer not received')
    expect(t.asking).toMatchObject({ key: 'complaintType', mode: 'check' })
    expect(said(t)).toContain('Just to make sure I understand: the money left your account, but the person you sent it to hasn’t received it. Is that right?')
  })

  it('an answer to another question that contradicts what happened is caught too', () => {
    const values = { customerName: v('Emmanuel'), complaintType: v('ATM debited, no cash'), amount: v('20000'), txnDate: v('2026-11-08') }
    const t = respond(req('ask', values, { key: 'txnType', mode: 'ask' }), 'Transfer')
    expect(said(t)).toBe('You said it was a transfer, but “ATM debited, no cash” is for cash that an ATM didn’t pay out. Which one is right?')
    expect(said(t)).not.toContain('noted')
  })

  it('an ATM withdrawal on the mobile app is caught', () => {
    const values = { customerName: v('Emmanuel'), accountNumber: v('0123456789'), phone: v('08031234567'), email: v('emmanuel@example.com'), address: v('12 Allen Avenue, Ikeja'), complaintType: v('Debited twice'), amount: v('20000'), txnDate: v('2026-11-08'), txnType: v('ATM withdrawal') }
    const t = respond(req('ask', values, { key: 'channel', mode: 'ask' }), 'Mobile app')
    expect(said(t)).toBe('You said it was on the mobile app, but “ATM withdrawal” is for taking out cash at an ATM. Which one is right?')
    // They meant the app: the type of transaction is asked again (more than one answer fits).
    const after = respond(req('ask', { ...values, channel: v('Mobile app') }, t.asking), 'Mobile app')
    expect(valueOf(after, 'txnType')).toBe('')
    expect(said(after)).toContain('So it was on the mobile app. Was it a transfer, a card payment')
  })

  it('nothing clear: asked again, then the buttons and the staff member', () => {
    const once = respond(req('ask', clashing, asking), 'Yes')
    expect(said(once)).toBe('Sorry, which one is right? You can tap one of the two answers below, or tell me in your own words.')
    expect(once.values ?? []).toEqual([])
    const twice = respond(req('ask', clashing, once.asking), 'Hmm')
    expect(said(twice)).toContain('tap one of the answers below')
  })

  it('a correction in the read-back that makes two answers disagree is asked about, never read back', () => {
    const all = {
      customerName: v('Ada Eze'), complaintType: v('Transfer not received'), amount: v('5000'), txnDate: v('2026-11-08'), txnType: v('Transfer'), channel: v('Mobile app'),
      txnRef: { ...v(''), skipped: true }, resolution: v('Refund or reverse it'), phone: v('08031234567'), email: { ...v(''), skipped: true }, address: v('12 Allen Avenue, Ikeja'), accountNumber: v('0123456789'),
    }
    const t = respond(req('readback', all), 'No, the type of transaction is wrong, it was a card payment')
    expect(t.readback).toBeFalsy()
    expect(said(t)).toContain('You said it was a card payment, but “Transfer not received” is for a transfer that didn’t reach the person. Which one is right?')
    // And the read-back gate itself never reads back answers that disagree.
    const gate = nextStep({ ...all, txnType: v('Card payment') })
    expect(gate.readback).toBeFalsy()
    expect(gate.asking).toMatchObject({ key: 'complaintType', clash: ['txnType'] })
  })

  it('with the AI: its reading of the answer is checked the same way, and nothing it guessed alongside is kept', () => {
    const values = { customerName: v('Emmanuel'), amount: v('50000'), txnType: { value: 'Transfer', source: 'ai-inferred' as const, confidence: 1, at: 1 } }
    const read = ai({ details: [{ field: 'complaintType', value: 'ATM debited, no cash', is_correction: false }, { field: 'channel', value: 'ATM', is_correction: false }] })
    const t = respond(req('ask', values, asked), 'ATM debited, no cash.', read)
    expect(said(t)).toBe(ATM_CLASH)
    expect(valueOf(t, 'channel')).toBeUndefined()
  })
})

describe('answers that agree are never questioned', () => {
  const rest = { customerName: v('Ada Eze'), amount: v('5000'), txnDate: v('2026-11-08') }
  const fits: [string, string, string][] = [
    ['Transfer not received', 'Transfer', 'Mobile app'],
    ['Transfer not received', 'Transfer', 'USSD'],
    ['Transfer not received', 'Transfer', 'Internet banking'],
    ['ATM debited, no cash', 'ATM withdrawal', 'ATM'],
    ['Unrecognised debit', 'Card payment', 'POS terminal'],
    ['Unrecognised debit', 'Transfer', 'Mobile app'],
    ['Debited twice', 'Card payment', 'POS terminal'],
    ['Debited twice', 'Bill or airtime payment', 'USSD'],
    ['Something else', 'Other', 'Not sure'],
    ['ATM debited, no cash', 'Other', 'Not sure'],
  ]
  it.each(fits)('%s, %s, %s', (complaintType, txnType, channel) => {
    const values = { ...rest, complaintType: v(complaintType), txnType: v(txnType), channel: v(channel) }
    expect(clashIn(values, WORKFLOW)).toBeUndefined()
    // Asked last, the answer is simply noted.
    const t = respond(req('ask', { ...values, txnType: undefined as never }, { key: 'txnType', mode: 'ask' }), txnType)
    expect(said(t)).not.toContain('Which one is right')
    expect(valueOf(t, 'txnType')).toBe(txnType)
  })
  it('a detail not given yet, or skipped, never clashes', () => {
    expect(clashIn({ ...rest, complaintType: v('ATM debited, no cash') }, WORKFLOW)).toBeUndefined()
    expect(clashIn({ ...rest, complaintType: v('ATM debited, no cash'), txnType: { ...v(''), skipped: true } }, WORKFLOW)).toBeUndefined()
  })
  it('a story with no failed transfer is not checked as one', () => {
    expect(understand('I sent 12,500 naira by transfer on Monday').complaintType).toBeUndefined()
    expect(understand('The ATM did not pay me but I was debited').complaintType?.value).toBe('ATM debited, no cash')
    expect(understand('I made a transfer and it failed').complaintType).toEqual({ value: 'Transfer not received', confidence: 0.6 })
  })
})

describe('an option in the customer’s own words is said from Assisa’s side', () => {
  it('in English: "block your card"', () => {
    expect(toCustomer('Block my card and investigate')).toBe('Block your card and investigate')
    expect(toCustomer('Refund or reverse it')).toBe('Refund or reverse it')
    const t = respond(req('ask', { customerName: v('Emmanuel') }, { key: 'resolution', mode: 'ask' }), 'Block my card.')
    expect(said(t)).toContain('I’ll note that you’d like the bank to block your card and investigate.')
    expect(valueOf(t, 'resolution')).toBe('Block my card and investigate') // the form keeps its own option
  })
  it('in the read-back', () => {
    const values = { customerName: v('Ada Eze'), complaintType: v('Debited twice'), amount: v('5000'), txnDate: v('2026-11-08'), txnType: v('Card payment'), channel: v('POS terminal'), resolution: v('Block my card and investigate') }
    expect(said(readback(values))).toContain('You’d like the bank to block your card and investigate.')
    expect(speaking('pcm', () => said(readback(values)))).toContain('You want make the bank block your card and investigate.')
  })
  it('in Pidgin', () => {
    const t = speaking('pcm', () => respond(req('ask', { customerName: v('Emmanuel') }, { key: 'resolution', mode: 'ask' }, 'pcm'), 'Block my card.'))
    expect(said(t)).toContain('you want make the bank block your card and investigate.')
    expect(said(t)).not.toContain('my card')
  })
})

describe('in Pidgin', () => {
  const values = { customerName: v('Emmanuel'), amount: v('50000'), txnDate: v('2026-11-08'), txnType: v('Transfer'), channel: v('Mobile app') }
  it('says what doesn’t fit, with the two choices', () => {
    const t = speaking('pcm', () => respond(req('ask', values, { key: 'complaintType', mode: 'ask' }, 'pcm'), 'ATM debited, no cash'))
    expect(said(t)).toBe('You talk say na transfer for mobile app, but “ATM debited, no cash” na for when ATM no pay you the cash wey dem don comot for your account. Which one correct?')
    const r = req('ask', { ...values, complaintType: v('ATM debited, no cash') }, t.asking, 'pcm')
    expect(quickReplies(r)).toEqual(['ATM debited, no cash', 'Transfer for mobile app'])
    // Tapping the Pidgin choice settles it.
    const after = speaking('pcm', () => respond(r, 'Transfer for mobile app'))
    expect(said(after)).toContain('Thank you. So na transfer for mobile app.')
    expect(valueOf(after, 'complaintType')).toBe('')
  })
  it('keeps the ATM', () => {
    const r = req('ask', { ...values, complaintType: v('ATM debited, no cash') }, { key: 'complaintType', mode: 'ask', clash: ['txnType', 'channel'] }, 'pcm')
    const after = speaking('pcm', () => respond(r, 'ATM debited, no cash'))
    expect(said(after)).toContain('Thank you. So na ATM withdrawal for ATM. I don change am for the form.')
  })
})

describe('"Sorry, I didn’t catch that" before the customer has spoken', () => {
  // Assisa has just asked for the reference; a word or two comes back from a voice listening isn't sure of.
  const values = { customerName: v('Emmanuel'), complaintType: v('Transfer not received'), amount: v('50000'), txnDate: v('2026-11-08'), txnType: v('Transfer'), channel: v('Mobile app') }
  const r = { ...req('ask', values, { key: 'txnRef', mode: 'ask' }), chat: [{ id: 1, from: 'assistant', text: 'Do you have the transaction reference or session ID? It’s okay if you don’t.', at: 0 }] } as AssistedRequest
  const unsure = { spoken: true, heard: { focus: 'unsure' as const, overlap: false, ignoredMs: 0 } }

  it('was said for a word or two of noise ("Thank you." in a quiet room)', () => {
    expect(said(respond(r, 'Thank you.', undefined, unsure))).toBe('Sorry, I didn’t catch that clearly. Could you say it again, please?')
  })
  it('now the chat quietly listens again instead', () => {
    expect(heardNothing(r, 'Thank you.', unsure)).toBe(true)
    expect(heardNothing(r, 'you', unsure)).toBe(true)
    expect(heardNothing(r, '', unsure)).toBe(true)
    expect(heardNothing(r, 'Thank you.', { spoken: true, heard: { focus: 'customer', overlap: true, ignoredMs: 0 } })).toBe(true)
  })
  it('but never ignores the customer', () => {
    expect(heardNothing(r, 'Yes', unsure)).toBe(false) // a yes or no
    expect(heardNothing(r, 'No.', unsure)).toBe(false)
    expect(heardNothing(r, 'FT2345678', unsure)).toBe(false) // it answers the question
    expect(heardNothing(r, 'What was the question?', unsure)).toBe(false) // more than a word or two
    expect(heardNothing(r, 'Thank you.', { spoken: true, heard: { focus: 'customer', overlap: false, ignoredMs: 0 } })).toBe(false) // their own voice
    expect(heardNothing(r, 'Thank you.', {})).toBe(false) // typed
  })
})

describe('the AI’s suggested words', () => {
  it('a dash reads as a comma', () => {
    expect(safeReply('No worry — I was asking for the transaction reference or session ID. Do you have it?')).toBe('No worry, I was asking for the transaction reference or session ID. Do you have it?')
    expect(safeReply('That’s fine – take your time.')).toBe('That’s fine, take your time.')
    expect(safeReply('Of course, let me explain.')).toBe('Of course, let me explain.')
  })
  it('are asked for in natural wording, without dashes, in both languages', () => {
    expect(instructionsFor()).toContain('natural, correct, everyday wording')
    expect(instructionsFor()).toContain('never a dash')
    expect(instructionsFor(undefined, 'pcm')).toContain('never a dash')
  })
})
