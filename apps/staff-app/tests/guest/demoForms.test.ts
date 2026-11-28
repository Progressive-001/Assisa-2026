import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
// The bank's own forms in "Try the demo": offered beside "a money problem" in the first question
// (said or tapped; the situations come only after, one question at a time), made-up details to
// answer with, and limits long enough for a longer form's questions.
import { describe, expect, it } from 'vitest'
import { SAMPLE_FORM } from '../../src/data/sampleForm'
import { WORKFLOW } from '../../src/data/workflow'
import { limitsFor, questionsIn } from '../../src/features/guest/demoForms'
import { FULL_DEMO_MESSAGES, GUEST_LIMITS } from '../../src/features/guest/guest'
import { DemoClock } from '../../src/ui/screens/KioskB'
import { answerFor, askedDetail, cameForChoices, madeUpForForm, demoFacts, demoLimits, situationChoices } from '../../src/features/guest/kioskDemo'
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

  it('a made-up person answers every question with one tap (tests/guest/madeUpEveryQuestion.test.ts)', () => {
    const person = madeUpForForm(SAMPLE_FORM)
    expect(answerFor(askedDetail(request({ phase: 'name' }), person)!)).toBe('My name is Kehinde Ogundeyi')
    expect(askedDetail(asking('phone'), person)?.value).toBe('0803 123 4567')
    expect(askedDetail(asking('address'), person)?.value).toBe('12 Allen Avenue, Ikeja, Lagos')
    expect(askedDetail(asking('occupation'), person)?.value).toBe('Trader')
  })

  it('limits: enough answers for two full demos, and enough for every question on a longer form', () => {
    const usual = { messages: GUEST_LIMITS.messages, ms: GUEST_LIMITS.idleMinutes * 60_000 }
    expect(limitsFor(undefined)).toEqual(usual)
    expect(limitsFor(WORKFLOW)).toEqual(usual)
    expect(limitsFor(short)).toEqual(usual)
    // Two full demos: a full one was measured at 12 customer messages.
    expect(usual.messages).toBeGreaterThanOrEqual(2 * FULL_DEMO_MESSAGES)
    const long = limitsFor(SAMPLE_FORM)
    expect(long.messages).toBeGreaterThanOrEqual(questionsIn(SAMPLE_FORM) + 6)
    expect(long.messages).toBeLessThanOrEqual(40)
    // The time figure is only the forgotten-tab backstop, so it never shrinks for a longer form.
    expect(long.ms).toBe(usual.ms)
    // Never more than 40 messages, however long the form.
    const huge: Workflow = { ...SAMPLE_FORM, fields: Array.from({ length: 60 }, (_, i) => ({ ...SAMPLE_FORM.fields[3], key: `q${i}` })) }
    expect(limitsFor(huge)).toEqual({ messages: 40, ms: usual.ms })
  })

  it('the allowance and the feedback use the form’s limits and name', () => {
    const at = 1_000_000
    // A long form of the bank's own gets more answers than the usual allowance (up to 40).
    const huge: Workflow = { ...SAMPLE_FORM, fields: Array.from({ length: 60 }, (_, i) => ({ ...SAMPLE_FORM.fields[3], key: `q${i}` })) }
    const limits = limitsFor(huge)
    expect(limits.messages).toBeGreaterThan(GUEST_LIMITS.messages)
    const chat = (n: number) => Array.from({ length: n }, (_, i) => ({ id: i + 1, from: 'customer', text: 'x', at: at + i * 1000 })) as AssistedRequest['chat']
    // One answer past what a visitor is usually given: over the usual allowance…
    const over = request({ chat: chat(GUEST_LIMITS.messages + 1) })
    expect(demoLimits(over, at + 60_000).out).toBe(true)
    // …but still within what that longer form is given.
    expect(demoLimits(over, at + 60_000, limits)).toMatchObject({ out: false, messagesLeft: limits.messages - (GUEST_LIMITS.messages + 1), limitMs: limits.ms })
    const r = over
    expect(demoFacts(r, null, 'en', at + 60_000, { name: 'Account opening', limits })).toMatchObject({ ended: 'early', situation: 'The bank’s form: Account opening (kiosk)' })
    expect(demoFacts(r, null, 'pcm', at + 60_000).situation).toBe('Their own situation (kiosk, in Pidgin)')
  })

  // The reason this changed: the dashboard showed 25 of 31 people leaving between "explained the
  // problem" and "reached the check". A full demo measures about 7.7 minutes, so a five-minute clock
  // was ending conversations that were still going well, and a slow reader or a slow speaker is
  // exactly the visitor this product exists for.
  describe('a slow visitor is never timed out', () => {
    const at = 1_000_000
    const chat = (n: number, gapMs: number) =>
      Array.from({ length: n }, (_, i) => ({ id: i + 1, from: 'customer', text: 'x', at: at + i * gapMs })) as AssistedRequest['chat']

    it('still working after ten minutes, with answers to spare, is not out', () => {
      // Eight answers, each two minutes apart: sixteen minutes of real conversation.
      const r = request({ chat: chat(8, 120_000) })
      expect(demoLimits(r, at + 8 * 120_000).out).toBe(false)
    })

    it('a long pause while thinking, spelling a name or reading the read-back is not losing the demo', () => {
      // Five minutes of silence mid-conversation, then they carry on.
      const r = request({ chat: chat(4, 1000) })
      const now = at + 3 * 1000 + 5 * 60_000
      expect(demoLimits(r, now).out).toBe(false)
    })

    it('a tab left untouched for longer than the idle window is reclaimed, and says so', () => {
      const r = request({ chat: chat(4, 1000) })
      const idle = at + 3 * 1000 + GUEST_LIMITS.idleMinutes * 60_000 + 1
      expect(demoLimits(r, idle)).toMatchObject({ out: true, msLeft: 0 })
      expect(demoFacts(r, null, 'en', idle).ended).toBe('time')
    })

    it('the allowance of answers is what ends a demo that was going fine', () => {
      const r = request({ chat: chat(GUEST_LIMITS.messages, 1000) })
      const now = at + (GUEST_LIMITS.messages - 1) * 1000
      expect(demoLimits(r, now)).toMatchObject({ out: true, messagesLeft: 0 })
      expect(demoFacts(r, null, 'en', now).ended).toBe('messages')
    })

    it('a finished demo is not out, however long it took', () => {
      const r = request({ chat: chat(4, 1000), phase: 'confirmed' })
      expect(demoLimits(r, at + 100 * 60_000).out).toBe(false)
    })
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

describe('the badge on the kiosk (what the visitor sees)', () => {
  const badge = (props: { messagesLeft: number; started: boolean }) => renderToStaticMarkup(createElement(DemoClock, props))

  it('says two demos before they start, and never a clock', () => {
    const fresh = badge({ messagesLeft: GUEST_LIMITS.messages, started: false })
    // "2 free demos", split across the number and its words.
    expect(fresh).toContain('<b>2</b>')
    expect(fresh).toContain('free demos')
    expect(fresh).not.toMatch(/\d:\d\d/)
    // No bar before they start: an empty meter is discouraging, a sentence is not.
    expect(fresh).not.toContain('kd-pill-bar')
  })

  it('counts what is left in demos, not in answers or minutes', () => {
    // Two full demos at the start.
    const fresh = badge({ messagesLeft: GUEST_LIMITS.messages, started: true })
    expect(fresh).toContain('<b>2</b>')
    expect(fresh).toContain('of 2 left')
    // Halfway: one demo's worth left.
    expect(badge({ messagesLeft: GUEST_LIMITS.messages / 2, started: true })).toContain('<b>1</b>')
    expect(badge({ messagesLeft: GUEST_LIMITS.messages / 4, started: true })).toContain('<b>½</b>')
    // Never a countdown, and never a ring.
    const running = badge({ messagesLeft: 12, started: true })
    expect(running).not.toMatch(/\d:\d\d/)
    expect(running).not.toContain('kd-ring')
    // The bar shows the budget left as a width (12 of 25 answers ≈ 48%).
    expect(running).toContain('width:48%')
  })

  it('never shows 0 demos while answers remain, and marks the last half', () => {
    // One answer left is still a half, not nothing.
    expect(badge({ messagesLeft: 1, started: true })).toContain('<b>½</b>')
    expect(badge({ messagesLeft: 1, started: true })).toContain('is-low')
    // Spent: now, and only now, nothing is left.
    expect(badge({ messagesLeft: 0, started: true })).toContain('<b>0</b>')
  })

  it('tells a screen reader the answers behind the demos', () => {
    expect(badge({ messagesLeft: 25, started: true })).toContain('2 of 2 demos left — that is 25 answers')
    expect(badge({ messagesLeft: 25, started: false })).toContain('Two full demos to try')
  })
})

