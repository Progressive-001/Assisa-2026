// A customer says something with nothing to do with the form (romantic, sexual, rude): Assisa never
// plays along. She says it isn't related to the form, and asks her question again.
import { describe, expect, it } from 'vitest'
import type { AssistedRequest, FieldValue } from '../../src/types'
import { registerForms } from '../../src/data/forms'
import { SAMPLE_FORM } from '../../src/data/sampleForm'
import { respond } from '../../src/features/assistant/agent'
import { safeReply } from '../../src/features/assistant/evidence'
import type { Interpretation } from '../../src/features/assistant/interpret'
import { offTopic } from '../../src/features/assistant/offTopic'

registerForms([SAMPLE_FORM])
const OFF = 'I’m sorry, that isn’t related to the form we’re filling in. Let’s please focus on it.'
const v = (value: string): FieldValue => ({ value, source: 'customer', at: 1 })
const asked = SAMPLE_FORM.fields.find((f) => f.key === 'occupation')!

function request(chat: string[] = []): AssistedRequest {
  return {
    id: 'AR-OFF', workflowId: SAMPLE_FORM.id, branch: 'Yaba Branch', staffName: 'T. Bello', createdAt: 1, status: 'draft', phase: 'ask', asking: { key: 'occupation', mode: 'ask' },
    chat: chat.map((text, i) => ({ id: i + 1, from: 'assistant' as const, text, at: i })), notice: null, identity: { state: 'not-checked' }, narrative: '', quarantined: 0,
    values: { customerName: v('Ada Eze') }, version: 0, confirmedVersion: null, handoff: 'sandbox', idempotencyKey: 'k', audit: [],
  } as AssistedRequest
}

describe('what is off the form', () => {
  it('romantic, sexual or abusive, in English or Pidgin', () => {
    for (const t of ['I love you', 'I want to have sex with you', 'Will you marry me?', 'You are so beautiful', 'You are stupid', 'shut up', 'I wan marry you', 'I love you die', 'you be mumu']) {
      expect(offTopic(t), t).toBe(true)
    }
  })

  it('never an answer that only sounds like it', () => {
    for (const t of ['Male', 'My sex is male', 'I’d love to', 'I love this bank', 'My account is for my baby', 'Teacher', 'You are right', 'Dear sir, I want to complain', 'Date of birth is 3 May 1990']) {
      expect(offTopic(t), t).toBe(false)
    }
  })
})

describe('Assisa', () => {
  it('doesn’t play along: says it isn’t related to the form, and asks her question again; nothing is kept', () => {
    const turn = respond(request(), 'I want to have sex with you')
    expect(turn.say).toEqual([OFF, asked.question])
    expect(turn.values ?? []).toEqual([])
    expect(turn.asking).toEqual({ key: 'occupation', mode: 'ask' })
  })

  it('when the understanding step calls it off topic, the same, never its reply', () => {
    const ai = { intent: 'off_topic', details: [], ask_for: [], declined: [], story: null, other_service: null, reply: 'Aww, that is sweet! What is your occupation?' } as unknown as Interpretation
    const turn = respond(request(), 'you make my heart beat', ai)
    expect(turn.say).toEqual([OFF, asked.question])
  })

  it('the third time, that the staff member is there to help', () => {
    const turn = respond(request([OFF, OFF]), 'I love you')
    expect(turn.say[0]).toBe(`${OFF} If you need anything else, the staff member is here to help.`)
  })

  it('a reply suggested by the AI that plays along is dropped', () => {
    expect(safeReply('That’s sweet of you! Now, what is your occupation?')).toBeUndefined()
    expect(safeReply('I love you too. What is your occupation?')).toBeUndefined()
    expect(safeReply('No worries. What work do you do?')).toBe('No worries. What work do you do?')
  })
})

describe('an ordinary kind word', () => {
  it('is thanked politely, then the question again, never told it is off the form', () => {
    for (const t of ['Thank you', 'Thank you so much', 'You are very helpful', 'Well done, thank you', 'You try o']) {
      const turn = respond(request(), t)
      expect(turn.say, t).toEqual([`Thank you, that’s kind of you. ${asked.question}`])
    }
  })

  it('the AI’s own polite thank-you is kept', () => {
    expect(safeReply('Thank you for your kind words! What work do you do?')).toBe('Thank you for your kind words! What work do you do?')
  })

  it('a kind word with an answer in it is the answer', () => {
    const turn = respond(request(), 'Thank you. Teacher.')
    expect(turn.values?.[0]).toMatchObject({ key: 'occupation', value: { value: 'Teacher' } })
  })
})
