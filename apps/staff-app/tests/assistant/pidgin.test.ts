// A whole conversation in Nigerian Pidgin, through the same state updates the app uses: Assisa
// greets, asks and reads back in Pidgin, and understands Pidgin answers. Rules only, so it runs free.
import { describe, expect, it } from 'vitest'
import type { AssistedRequest } from '../../src/types'
import { applyIdentity, applyTurn } from '../../src/features/request/requestOps'
import { opening, quickReplies, respond } from '../../src/features/assistant/agent'
import { LOST, UNSURE, yesNo } from '../../src/features/assistant/answers'
import { declines } from '../../src/features/assistant/understand'
import { kindWords } from '../../src/features/assistant/offTopic'
import { linesFor, speaking } from '../../src/features/language/lines'
import { EN } from '../../src/features/language/lines/en'
import { PCM } from '../../src/features/language/lines/pcm'
import { WORKFLOW } from '../../src/data/workflow'
import { instructionsFor } from '../../server/understand'
import { openaiInstructions } from '../../src/features/voice/instructions'

function newRequest(language: 'en' | 'pcm' = 'pcm'): AssistedRequest {
  const blank: AssistedRequest = {
    id: 'AR-PCM', workflowId: 'txn-complaint', branch: 'Yaba Branch', staffName: 'A. Johnson', createdAt: Date.now(), status: 'draft', phase: 'greet', asking: null, chat: [],
    notice: null, identity: { state: 'not-checked' }, narrative: '', quarantined: 0, values: {}, version: 0, confirmedVersion: null, handoff: 'sandbox', idempotencyKey: 'pcm-key', audit: [],
    language,
  }
  return speaking(language, () => applyTurn(blank, opening()))
}

/** Everything Assisa said since the customer last spoke. */
const lastSaid = (r: AssistedRequest) => {
  const i = r.chat.map((m) => m.from).lastIndexOf('customer')
  return r.chat.slice(i + 1).filter((m) => m.from === 'assistant').map((m) => m.text).join(' ')
}

/** The complaint form's English questions: none may be heard in a Pidgin conversation. */
const ENGLISH_QUESTIONS = WORKFLOW.fields.flatMap((f) => [f.question, f.simpler, f.askFor]).filter((q): q is string => !!q)

describe('a whole conversation in Pidgin', () => {
  it('from "Make I talk" to a confirmed read-back, every line in Pidgin and every answer understood', () => {
    let r = newRequest()
    const say = (text: string) => {
      r = speaking('pcm', () => applyTurn(r, respond(r, text)))
      return lastSaid(r)
    }
    expect(lastSaid(r)).toContain('My name na Assisa')

    expect(say('Make I talk')).toContain('Please, wetin be your name?')
    expect(r.notice?.choice).toBe('voice-or-text')
    say('Oyerinde Emmanuel')
    r = speaking('pcm', () => applyIdentity(r, 'verified', 'IDV-test'))
    // The form's order: the customer's details first.
    expect(r.asking?.key).toBe('accountNumber')
    expect(say('2059394884')).toContain('Which phone number the bank fit use reach you')
    expect(say('0902 054 5004')).toContain('wey end with 5004')
    say('I no get email')
    expect(r.values.email?.skipped).toBe(true)
    say('27 Ojodu Bridge, Abeokuta, Ogun State')
    expect(r.phase).toBe('story')

    expect(say('I send 200,000 naira transfer give my friend for mobile app, but e no reach am')).toContain('And when e happen?')
    expect(r.values.complaintType?.value).toBe('Transfer not received')
    expect(r.values.amount?.value).toBe('200000')
    expect(say('6th of September 2025')).toContain('You get the transaction reference or session ID?')
    expect(say('I no get am')).toContain('Last one, wetin you want make the bank do for you?')
    expect(r.values.txnRef?.skipped).toBe(true)
    // The last box: then the read-back.
    expect(say('Make dem return my money')).toContain('Everything correct?')
    expect(r.values.resolution?.value).toBe('Refund or reverse it')
    expect(r.phase).toBe('readback')

    // A correction, then "na only that", then confirmed.
    expect(say('No, something no correct')).toBe('No problem. Which one you wan correct?')
    say('The phone number')
    expect(say('0902 044 5004')).toContain('Now e end with 5004')
    expect(r.values.phone?.value).toBe('0902 044 5004')
    say('No, na only that')
    expect(r.confirmedVersion).toBeNull()
    say('Yes, e correct')
    expect(r.confirmedVersion).toBe(r.version)

    // Not one of the form's English questions was said.
    const said = r.chat.filter((m) => m.from === 'assistant').map((m) => m.text).join('\n')
    for (const q of ENGLISH_QUESTIONS) expect(said, q).not.toContain(q)
  })

  it('the buttons are in Pidgin, and each one is understood when tapped', () => {
    const r = newRequest()
    expect(quickReplies(r)).toEqual(['Make I talk', 'Make I type', 'Make the staff type for me', 'I go use the paper form'])
    const chose = (tap: string) => speaking('pcm', () => respond(r, tap))
    expect(chose('Make I talk').notice).toBe('voice-or-text')
    expect(chose('Make I type').notice).toBe('text-touch')
    expect(chose('Make the staff type for me').notice).toBe('staff-assisted')
    expect(chose('I go use the paper form').phase).toBe('closed')
    expect(yesNo(PCM.tapAllCorrect)).toBe('yes')
    expect(yesNo(PCM.tapSomethingWrong)).toBe('no')
    expect(yesNo(PCM.tapThatsAll)).toBe('no')
    expect(declines(PCM.tapNoneToGive)).toBe(true)
  })

  it('an English conversation is just as before', () => {
    const r = newRequest('en')
    expect(quickReplies(r)).toEqual(['Speak', 'Type', 'Staff will type for me', 'I’d rather use the paper form'])
    expect(lastSaid(r)).not.toContain('My name na')
    const asked = speaking('en', () => applyTurn(applyTurn(r, respond(r, 'Speak')), respond(applyTurn(r, respond(r, 'Speak')), 'Ada Eze')))
    expect(lastSaid(asked)).not.toMatch(/\b(dey|wetin|abeg)\b/)
  })
})

describe('Pidgin answers Assisa understands', () => {
  it('"I no get am" and friends: nothing to give', () => {
    for (const t of ['I no get am', 'I no get any', 'e no dey', 'make we skip am', 'leave am', 'I no remember']) expect(declines(t), t).toBe(true)
  })
  it('yes and no', () => {
    for (const t of ['Na so', 'na im', 'e correct', 'e dey fine', 'everything dey correct', 'yes o']) expect(yesNo(t), t).toBe('yes')
    for (const t of ['No be so', 'e no correct', 'e no fine']) expect(yesNo(t), t).toBe('no')
  })
  it('not sure, or lost', () => {
    for (const t of ['I no sabi', 'I no fit remember']) expect(UNSURE.test(t.toLowerCase()), t).toBe(true)
    for (const t of ['wetin you mean', 'I no get wetin you talk', 'abeg talk am again']) expect(LOST.test(t.toLowerCase()), t).toBe(true)
  })
  it('a kind word in Pidgin is thanked, never taken as off the form', () => {
    for (const t of ['You try o', 'Tank you', 'You too much', 'God go bless you']) expect(kindWords(t), t).toBe(true)
  })
})

describe('every line, in both languages', () => {
  it('Pidgin has every line English has', () => {
    expect(Object.keys(PCM).sort()).toEqual(Object.keys(EN).sort())
  })
  it('a masked number is said as "wey end with" in Pidgin', () => {
    expect(linesFor('pcm').endingIn({ digits: '4884' })).toBe('wey end with 4884')
    expect(linesFor('en').endingIn({ digits: '4884' })).toBe('ending in 4884')
  })
  it('every complaint question has a Pidgin wording', () => {
    for (const f of WORKFLOW.fields.filter((f) => f.question)) expect(PCM.complaintQuestions[f.key]?.question, f.key).toBeTruthy()
  })
})

describe('the understanding step and the voice, in Pidgin', () => {
  it('a suggested reply is asked for in Pidgin; English is word for word as before', () => {
    expect(instructionsFor(undefined, 'pcm')).toContain('in simple, respectful Nigerian Pidgin')
    expect(instructionsFor()).toBe(instructionsFor(undefined, 'en'))
    expect(instructionsFor()).not.toContain('the customer chose Pidgin')
  })
  it('the voice speaks with a Pidgin accent; English is unchanged', () => {
    expect(openaiInstructions('', '', 'pcm')).toContain('the line is in Nigerian Pidgin')
    expect(openaiInstructions('', '', 'pcm')).not.toContain('Accent: natural Nigerian English')
    expect(openaiInstructions()).toBe(openaiInstructions('', '', 'en'))
    expect(openaiInstructions()).toContain('Accent: natural Nigerian English')
  })
})
