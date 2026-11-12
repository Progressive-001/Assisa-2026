// The bank's own forms in "Try the demo": offered beside "a money problem" in the first question
// (said or tapped; the situations come only after, one question at a time), made-up details to
// answer with, and limits long enough for a longer form's questions.
import { describe, expect, it } from 'vitest'
import { SAMPLE_FORM } from '../../src/data/sampleForm'
import { WORKFLOW } from '../../src/data/workflow'
import { DEMO_PERSON, limitsFor, questionsIn } from '../../src/features/guest/demoForms'
import { GUEST_LIMITS } from '../../src/features/guest/guest'
import { answerFor, askedDetail, cameForChoices, demoFacts, demoLimits, situationChoices } from '../../src/features/guest/kioskDemo'
import { pickSpoken } from '../../src/features/kiosk/spokenChoice'
import { SCENARIOS } from '../../src/features/guest/scenarios'
import { EN } from '../../src/features/language/lines/en'
import { PCM } from '../../src/features/language/lines/pcm'
import type { AssistedRequest, Workflow } from '../../src/types'

const short: Workflow = { ...SAMPLE_FORM, id: 'form-short', name: 'Card request', fields: SAMPLE_FORM.fields.slice(0, 4) }
const request = (over: Partial<AssistedRequest>): AssistedRequest =>
  ({ id: 'AR-1', workflowId: SAMPLE_FORM.id, phase: 'ask', asking: null, chat: [], values: {}, ...over }) as AssistedRequest
const asking = (key: string) => request({ asking: { key, mode: 'ask' } as AssistedRequest['asking'] })

describe('the bank’s own forms in the demo', () => {
  it('the first question is short: a money problem, or a form by its name; tapped, or said', () => {
    const choices = cameForChoices('en', [SAMPLE_FORM, short])
    expect(choices.map((c) => c.label)).toEqual(['A money problem', 'Account opening', 'Card request'])
    expect(cameForChoices('pcm', [SAMPLE_FORM]).map((c) => c.label)).toEqual(['Money wahala', 'Account opening'])
    expect(pickSpoken('I have a complaint about a transfer', choices)).toBe(0)
    expect(pickSpoken('account opening please', choices)).toBe(1)
    // With no forms loaded: the money problem alone (the kiosk then goes straight to its situations).
    expect(cameForChoices('en')).toHaveLength(1)
    // The situations are their own question, after it: never the forms among them.
    expect(situationChoices('en')).toHaveLength(SCENARIOS.length + 1)
    expect(situationChoices('en').map((c) => c.label)).not.toContain('Account opening')
  })

  it('a made-up person answers the name, phone and address with one tap', () => {
    expect(answerFor(askedDetail(request({ phase: 'name' }), DEMO_PERSON)!)).toBe('My name is Kehinde Ogundeyi')
    expect(askedDetail(asking('phone'), DEMO_PERSON)?.value).toBe('0803 123 4567')
    expect(askedDetail(asking('address'), DEMO_PERSON)?.label).toBe('Address')
    // Anything else is theirs to make up.
    expect(askedDetail(asking('occupation'), DEMO_PERSON)).toBeUndefined()
  })

  it('limits: the usual ones for the complaint and a short form; enough for every question on a longer one', () => {
    const usual = { messages: GUEST_LIMITS.messages, ms: GUEST_LIMITS.minutes * 60_000 }
    expect(limitsFor(undefined)).toEqual(usual)
    expect(limitsFor(WORKFLOW)).toEqual(usual)
    expect(limitsFor(short)).toEqual(usual)
    const long = limitsFor(SAMPLE_FORM)
    expect(long.messages).toBeGreaterThanOrEqual(questionsIn(SAMPLE_FORM) + 6)
    expect(long.messages).toBeLessThanOrEqual(30)
    expect(long.ms).toBeGreaterThan(usual.ms)
    expect(long.ms).toBeLessThanOrEqual(10 * 60_000)
    // Never more than 30 messages, however long the form.
    const huge: Workflow = { ...SAMPLE_FORM, fields: Array.from({ length: 60 }, (_, i) => ({ ...SAMPLE_FORM.fields[3], key: `q${i}` })) }
    expect(limitsFor(huge)).toEqual({ messages: 30, ms: 10 * 60_000 })
  })

  it('the clock and the feedback use the form’s limits and name', () => {
    const at = 1_000_000
    const sent = Array.from({ length: 16 }, (_, i) => ({ id: i + 1, from: 'customer', text: 'x', at: at + i * 1000 }))
    const r = request({ chat: sent as AssistedRequest['chat'] })
    // 16 messages: over the usual 15, within a longer form's.
    expect(demoLimits(r, at + 60_000).out).toBe(true)
    const limits = limitsFor(SAMPLE_FORM)
    expect(demoLimits(r, at + 60_000, limits)).toMatchObject({ out: false, messagesLeft: limits.messages - 16, limitMs: limits.ms })
    expect(demoFacts(r, null, 'en', at + 60_000, { name: 'Account opening', limits })).toMatchObject({ ended: 'early', situation: 'The bank’s form: Account opening (kiosk)' })
    expect(demoFacts(r, null, 'pcm', at + 60_000).situation).toBe('Their own situation (kiosk, in Pidgin)')
  })

  it('what Assisa says about them never says "AI", in English or Pidgin', () => {
    for (const T of [EN, PCM]) {
      const said = [T.demoMoneyTitle, T.demoMoneySub, T.demoPick, T.demoFormUploaded({ questions: 12 }), T.demoFormExample({ questions: 12 }), T.demoFormSaid, T.demoTapHint, T.demoNoticeForm, T.demoWelcomeSaid, T.demoHear, T.demoHearAgain]
      for (const line of said) expect(line).not.toMatch(/\bAI\b|artificial/i)
      // Short enough to take in at once: no turn of hers here is longer than two short sentences.
      for (const line of said) expect(line.length).toBeLessThanOrEqual(120)
    }
  })
})
