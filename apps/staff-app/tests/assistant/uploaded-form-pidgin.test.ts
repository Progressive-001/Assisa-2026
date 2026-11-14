// An uploaded form in a Pidgin conversation: Assisa asks the form's questions in their Pidgin wording
// (written after the form was read, checked by staff), and in English when a question has none. An
// English conversation is exactly as before. Rules only, so it runs free.
import { describe, expect, it } from 'vitest'
import type { AssistedRequest, FieldValue, Workflow } from '../../src/types'
import { registerForms } from '../../src/data/forms'
import { SAMPLE_FORM, SAMPLE_PIDGIN } from '../../src/data/sampleForm'
import { respond } from '../../src/features/assistant/agent'
import { withPidgin } from '../../src/features/forms/normalise'
import { speaking, type Language } from '../../src/features/language/lines'

/** The sample form with its questions in Pidgin; another copy without. */
const IN_PIDGIN: Workflow = { ...withPidgin(SAMPLE_FORM, SAMPLE_PIDGIN, new Map(SAMPLE_FORM.fields.map((f) => [f.key, f.question]))).form, id: 'test-opening-pidgin-v1' }
const NO_PIDGIN: Workflow = { ...SAMPLE_FORM, id: 'test-opening-english-v1' }
registerForms([IN_PIDGIN, NO_PIDGIN])

const v = (value: string): FieldValue => ({ value, source: 'customer', at: 1 })

function request(form: Workflow, language: Language, phase: AssistedRequest['phase'], values: AssistedRequest['values'], asking: AssistedRequest['asking'] = null): AssistedRequest {
  return {
    id: 'AR-OPEN', workflowId: form.id, branch: 'Yaba Branch', staffName: 'A. Johnson', createdAt: 1, language,
    status: 'draft', phase, asking, chat: [], notice: null, identity: { state: 'not-checked' }, narrative: '',
    quarantined: 0, values, version: 0, confirmedVersion: null, handoff: 'sandbox', idempotencyKey: 'k', audit: [],
  } as AssistedRequest
}
const answer = (r: AssistedRequest, text: string) => speaking(r.language, () => respond(r, text))

describe('an uploaded form in Pidgin', () => {
  it('the form’s first question is asked in Pidgin', () => {
    const turn = answer(request(IN_PIDGIN, 'pcm', 'name', {}), 'Ada Eze')
    expect(turn.say.at(-1)).toBe(SAMPLE_PIDGIN.dateOfBirth.question)
  })

  it('the next question, the simpler words, and what to say after "yes, I have it" are all in Pidgin', () => {
    const before = { customerName: v('Ada Eze'), dateOfBirth: v('1990-03-12'), gender: v('Female'), maritalStatus: { value: '', source: 'customer' as const, skipped: true, at: 1 } }
    const atState = request(IN_PIDGIN, 'pcm', 'ask', before, { key: 'stateOfOrigin', mode: 'ask' })
    expect(answer(atState, 'Enugu').say.at(-1)).toBe(SAMPLE_PIDGIN.phone.question)
    const unsure = answer(request(IN_PIDGIN, 'pcm', 'ask', { customerName: v('Ada Eze') }, { key: 'occupation', mode: 'ask' }), 'I no understand')
    expect(unsure.say.join(' ')).toContain(SAMPLE_PIDGIN.occupation.simpler)
    expect(unsure.say.join(' ')).not.toContain('What is your job?')
    const yes = answer(request(IN_PIDGIN, 'pcm', 'ask', { customerName: v('Ada Eze') }, { key: 'email', mode: 'ask' }), 'Yes')
    expect(yes.say.join(' ')).toContain(SAMPLE_PIDGIN.email.ask_for)
  })

  it('a form without Pidgin wording is asked in English, as before', () => {
    const turn = answer(request(NO_PIDGIN, 'pcm', 'name', {}), 'Ada Eze')
    expect(turn.say.at(-1)).toBe('What is your date of birth?')
  })
})

describe('an English conversation is as before', () => {
  it('the same questions, word for word, whether the form has Pidgin or not', () => {
    for (const form of [IN_PIDGIN, NO_PIDGIN]) {
      expect(answer(request(form, 'en', 'name', {}), 'Ada Eze').say.at(-1)).toBe('What is your date of birth?')
      const unsure = answer(request(form, 'en', 'ask', { customerName: v('Ada Eze') }, { key: 'occupation', mode: 'ask' }), 'I don’t understand')
      expect(unsure.say.join(' ')).toContain('What is your job? For example, trader or teacher.')
      expect(answer(request(form, 'en', 'ask', { customerName: v('Ada Eze') }, { key: 'email', mode: 'ask' }), 'Yes').say.join(' ')).toContain('Great. What’s your email address?')
    }
  })

  it('so is a conversation with no language set', () => {
    const r = { ...request(IN_PIDGIN, 'en', 'name', {}), language: undefined }
    expect(respond(r, 'Ada Eze').say.at(-1)).toBe('What is your date of birth?')
  })
})
