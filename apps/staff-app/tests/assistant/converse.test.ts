// Bank Privacy Mode's conversation path, the browser's side (features/assistant/converse.ts): when
// her rules can't answer, a reply in her words is asked for with only a de-identified sentence and
// the form's labels and states; the reply sets nothing, and her own question still follows. Works on
// any uploaded form, not only the bank's. The server is a stand-in: nothing is called.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import type { AssistedRequest, FieldValue, Workflow } from '../../src/types'
import { registerForms } from '../../src/data/forms'
import { respond } from '../../src/features/assistant/agent'
import { conversePayload, replyFor, signedReplies, tookNothing, wantsReply } from '../../src/features/assistant/converse'
import { setServerPrivacy } from '../../src/features/privacy/bankMode'
import { applyTurn } from '../../src/features/request/requestOps'
import { oneVoiceSpeech } from '../../src/features/voice/tts/oneVoice'
import { speakable } from '../../src/features/voice/speakable'
import { WORKFLOW } from '../../src/data/workflow'

/** A form a customer uploaded: a clinic's registration (nothing to do with a bank). */
const CLINIC: Workflow = {
  id: 'test-clinic-registration-v1',
  name: 'Lagos Clinic patient registration',
  summary: 'Register as a new patient.',
  identityRequired: false,
  identityReason: '',
  fields: [
    { key: 'customerName', label: 'Patient name', kind: 'text', route: 'ai', required: true, critical: false, question: 'What is the patient’s full name?' },
    { key: 'phone', label: 'Phone number', kind: 'phone', route: 'ai', required: true, critical: false, spoken: 'masked', shown: 'masked', question: 'What phone number can the clinic call?' },
    { key: 'kin', label: 'Next of kin', kind: 'text', route: 'ai', required: true, critical: false, question: 'Who is your next of kin?' },
    { key: 'bloodGroup', label: 'Blood group', kind: 'text', route: 'ai', required: false, critical: false, question: 'What is your blood group, if you know it?' },
  ],
}
registerForms([CLINIC])

const v = (value: string): FieldValue => ({ value, source: 'customer', at: 1 })
function request(workflowId: string, values: AssistedRequest['values'], asking: AssistedRequest['asking']): AssistedRequest {
  return {
    id: 'AR-CONV', workflowId, branch: 'Yaba Branch', staffName: 'A. Johnson', createdAt: 1, status: 'draft', phase: 'ask', asking, chat: [], notice: null,
    identity: { state: 'verified' }, narrative: '', quarantined: 0, values, version: 0, confirmedVersion: null, handoff: 'sandbox', idempotencyKey: 'k', audit: [],
  } as AssistedRequest
}

/** A stand-in for /api/converse: records what was sent, answers with `reply`. */
function server(reply: string | null) {
  const sent: string[] = []
  const send = (async (_url: string, init?: RequestInit) => {
    sent.push(String(init?.body ?? ''))
    return Response.json({ reply, token: reply ? 'signed-by-the-server' : undefined })
  }) as unknown as typeof fetch
  return { sent, send }
}

beforeAll(() => setServerPrivacy({ bank: true, demoOpen: false, replies: true }))
afterAll(() => setServerPrivacy(null))

describe('a reply in her words, on an uploaded clinic form', () => {
  const r = request(CLINIC.id, { customerName: v('Adaeze Okonkwo'), phone: v('0803 123 4567') }, { key: 'kin', mode: 'ask' })

  it('sends only the de-identified sentence, the form’s labels and questions, and states', () => {
    const payload = conversePayload(r, 'My name is Adaeze Okonkwo, my number is 0803 123 4567. What does next of kin mean?')
    const text = JSON.stringify(payload)
    expect(text).not.toMatch(/Adaeze|Okonkwo|0803|123 4567/)
    expect(payload.sentence).toContain('What does next of kin mean?')
    expect(payload.form.name).toBe('Lagos Clinic patient registration')
    expect(payload.form.fields).toEqual([
      { label: 'Patient name', question: 'What is the patient’s full name?', state: 'captured' },
      { label: 'Phone number', question: 'What phone number can the clinic call?', state: 'captured' },
      { label: 'Next of kin', question: 'Who is your next of kin?', state: 'missing' },
      { label: 'Blood group', question: 'What is your blood group, if you know it?', state: 'missing' },
    ])
    expect(payload.asking).toEqual({ label: 'Next of kin', question: 'Who is your next of kin?' })
  })

  it('her rules can’t answer “What does next of kin mean?”: a reply is asked for, and explains it; nothing is set', async () => {
    const question = 'What does next of kin mean?'
    const local = respond(r, question, undefined, { spoken: true })
    expect(tookNothing(r, local)).toBe(true)
    expect(wantsReply(r, local)).toBe(true)
    const said = 'Next of kin is the person the clinic should contact if they can’t reach you, usually a close relative.'
    const { send, sent } = server(said)
    const words = await replyFor(r, question, send)
    expect(sent).toHaveLength(1)
    expect(sent[0]).not.toMatch(/Adaeze|0803/)
    const turn = respond(r, question, words, { spoken: true })
    const after = applyTurn(r, turn)
    // Her reply, then her own question; no detail set or changed.
    expect(after.chat.at(-1)?.text).toBe(`${said} Who is your next of kin?`)
    expect(after.values).toEqual(r.values)
    expect(after.asking).toMatchObject({ key: 'kin', mode: 'ask' })
    // The voice may say it: it was signed by the server (which checks the signature again).
    expect(signedReplies(after.chat.at(-1)!.text)).toEqual([{ text: said, token: 'signed-by-the-server' }])
    const spoken = oneVoiceSpeech(speakable(after.chat.at(-1)!.text), { forms: [CLINIC], generated: [speakable(said)] })
    expect(spoken.text).toBe(speakable(`${said} Who is your next of kin?`))
    expect(spoken.generated).toEqual([speakable(said)])
  })

  it('a reply with a value or a promise in it is not used: her fixed line instead', async () => {
    for (const bad of ['Thanks Adaeze, we will call 08031234567.', 'You will definitely be seen today.', 'I’ve noted that your next of kin is your mother.']) {
      const { send } = server(bad)
      expect(await replyFor(r, 'Will you call me?', send), bad).toBeUndefined()
    }
  })

  it('an answer her rules can take never asks for a reply', () => {
    const local = respond(r, 'My sister, Ngozi Okonkwo', undefined, { spoken: true })
    expect(tookNothing(r, local)).toBe(false)
  })
})

describe('on the bank’s complaint form', () => {
  it('“What happens next?” while she asks the amount: a reply, then the amount question again', async () => {
    const r = request(WORKFLOW.id, { customerName: v('Ada Eze') }, { key: 'amount', mode: 'ask' })
    const local = respond(r, 'What happens next?', undefined, { spoken: true })
    expect(wantsReply(r, local)).toBe(true)
    const said = 'Once the form is complete, you check it on the screen and a member of staff takes it from there.'
    const words = await replyFor(r, 'What happens next?', server(said).send)
    const after = applyTurn(r, respond(r, 'What happens next?', words, { spoken: true }))
    expect(after.chat.at(-1)?.text.startsWith(said)).toBe(true)
    expect(after.chat.at(-1)?.text).toMatch(/\?$/)
    expect(after.values.amount).toBeUndefined()
  })

  it('without the path (switched off on the server), her fixed line, and nothing is asked', () => {
    setServerPrivacy({ bank: true, demoOpen: false, replies: false })
    const r = request(WORKFLOW.id, {}, { key: 'amount', mode: 'ask' })
    expect(wantsReply(r, respond(r, 'What happens next?', undefined, { spoken: true }))).toBe(false)
    setServerPrivacy({ bank: true, demoOpen: false, replies: true })
  })

  it('offline or refused: her fixed line', async () => {
    const r = request(WORKFLOW.id, {}, { key: 'amount', mode: 'ask' })
    const down = (async () => {
      throw new Error('offline')
    }) as unknown as typeof fetch
    expect(await replyFor(r, 'Hello?', down)).toBeUndefined()
    vi.restoreAllMocks()
  })
})
