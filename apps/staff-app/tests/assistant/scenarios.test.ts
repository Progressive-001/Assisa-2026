// The owner's six banking scenarios (docs/private/specs/Natural_Voice_and_Bank_Privacy_Mode.md, §8),
// with Bank Privacy Mode ON: no understanding model, no outside listening, and only her own fixed
// lines for the outside voice. Each reply is also split as the tablet would say it
// (features/voice/tts/speechPlan.ts) and checked: nothing of the customer's goes to the outside voice.
//
// The words are fixed under test (tests/setup.ts): each pool's first line, no fillers.
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import type { AssistedRequest } from '../../src/types'
import { applyIdentity, applyTurn } from '../../src/features/request/requestOps'
import { opening, respond } from '../../src/features/assistant/agent'
import { interpret, wantsAI } from '../../src/features/assistant/interpret'
import { setServerPrivacy, bankPrivacyMode } from '../../src/features/privacy/bankMode'
import { isApprovedLine } from '../../src/features/privacy/approvedLines'
import { planSpeech } from '../../src/features/voice/tts/speechPlan'
import { speakable } from '../../src/features/voice/speakable'
import { cutInOn } from '../../src/features/voice/cutIn'
import { linesFor } from '../../src/features/language/lines'
import { WORKFLOW } from '../../src/data/workflow'

const EN = linesFor('en')
/** Anything sent to the network in these tests fails it. */
const sent: string[] = []

// Thursday 26 November 2026: "yesterday" is Wednesday 25 November.
beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 10, 26, 10, 0))
  setServerPrivacy({ bank: true, demoOpen: false })
  vi.stubGlobal('fetch', async (url: unknown) => {
    sent.push(String(url))
    throw new Error('No network in tests')
  })
})
afterEach(() => expect(sent).toEqual([]))
afterAll(() => {
  setServerPrivacy(null)
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const lastSaid = (r: AssistedRequest) => {
  const i = r.chat.map((m) => m.from).lastIndexOf('customer')
  return r.chat
    .slice(i + 1)
    .filter((m) => m.from === 'assistant')
    .map((m) => m.text)
    .join(' ')
}

function newRequest(): AssistedRequest {
  const blank = {
    id: 'AR-SCENARIO', workflowId: 'txn-complaint', branch: 'Yaba Branch', staffName: 'A. Johnson', createdAt: 0, status: 'draft', phase: 'greet', asking: null, chat: [],
    notice: null, identity: { state: 'not-checked' }, narrative: '', quarantined: 0, values: {}, version: 0, confirmedVersion: null, handoff: 'sandbox', idempotencyKey: 'k', audit: [],
  } as unknown as AssistedRequest
  return applyTurn(blank, opening())
}

/** What goes to the outside voice, as the tablet would split it: only approved fixed lines. */
function outsideVoiceGets(text: string): string {
  const parts = planSpeech(speakable(text), [WORKFLOW])
  for (const p of parts.filter((x) => x.by === 'outside')) expect(isApprovedLine(p.text, [WORKFLOW]), p.text).toBe(true)
  return parts
    .filter((x) => x.by === 'outside')
    .map((x) => x.text)
    .join(' ')
}

/** A conversation up to "tell me what happened", in Bank Privacy Mode, by her own rules only. */
async function toTheStory() {
  let r = newRequest()
  const say = async (text: string) => {
    expect(wantsAI(r)).toBe(false)
    expect(await interpret(r, text)).toBeUndefined()
    r = applyTurn(r, respond(r, text, undefined, { spoken: true }))
    return lastSaid(r)
  }
  await say('Speak')
  await say('Ada Eze')
  await say('Yes')
  r = applyIdentity(r, 'verified', 'IDV-test')
  await say('0123456789')
  await say('08031234567')
  await say('No')
  expect(await say('12 Allen Avenue, Ikeja, Lagos')).toMatch(/tell me what happened\.$/)
  expect(r.phase).toBe('story')
  return { say, now: () => r }
}

describe('the six banking scenarios, in Bank Privacy Mode', () => {
  it('is in Bank Privacy Mode: a signed-in session on a deployment with it on', () => {
    expect(bankPrivacyMode()).toBe(true)
  })

  it('A. a complaint explained: she understands, says what she has, and asks only for the amount', async () => {
    const c = await toTheStory()
    const reply = await c.say('I made a transfer yesterday but the person hasn’t received the money.')
    expect(reply).toMatch(/^Okay, I understand\. Let’s look into that\. So far I have: transfer not received, on Wed, 25 Nov 2026\. How much money was involved\?$/)
    expect(c.now().asking).toMatchObject({ key: 'amount', mode: 'ask' })
    expect(c.now().values.complaintType?.value).toBe('Transfer not received')
    expect(c.now().values.txnDate?.value).toBe('2026-11-25')
    // Her voice says her own words; the date is said by the tablet.
    const out = outsideVoiceGets(reply)
    expect(out).toContain('Okay, I understand. Let’s look into that.')
    expect(out).toContain('How much money was involved?')
    expect(out).not.toMatch(/25|Nov/)
  })

  it('B. several details at once: the amount, the day, the channel and the complaint are all kept, and none is asked again', async () => {
    const c = await toTheStory()
    const reply = await c.say('I transferred ₦200,000 yesterday through the mobile app, but the money hasn’t arrived.')
    const v = c.now().values
    expect(v.complaintType?.value).toBe('Transfer not received')
    expect(v.amount?.value).toBe('200000')
    expect(v.txnDate?.value).toBe('2026-11-25')
    expect(v.channel?.value).toBe('Mobile app')
    expect(reply).toContain('So far I have: transfer not received, ₦200,000, on Wed, 25 Nov 2026, on the mobile app.')
    // The next question is about something not said yet.
    expect(['complaintType', 'amount', 'txnDate', 'channel']).not.toContain(c.now().asking?.key)
    const out = outsideVoiceGets(reply)
    expect(out).not.toMatch(/200|25 Nov|mobile app/i)
  })

  it('C. a correction: the date is put right through the usual checks, and she says so plainly', async () => {
    const c = await toTheStory()
    await c.say('I made a transfer on Tuesday but the person hasn’t received the money.')
    expect(c.now().values.txnDate?.value).toBe('2026-11-24')
    const reply = await c.say('Actually, I made that transfer on Monday, not Tuesday.')
    expect(c.now().values.txnDate?.value).toBe('2026-11-23')
    // One of her fixed openers for a correction, then exactly what changed.
    expect(reply).toMatch(/^(Of course|Got it|Sure|Okay, thank you|Sorry about that)\. I’ve corrected (the transaction date|it) to Mon, 23 Nov 2026\./)
    expect(outsideVoiceGets(reply)).not.toMatch(/23|Nov|Mon/)
  })

  it('D. the customer doesn’t have a detail: “That’s alright. We can continue without it.”', async () => {
    const c = await toTheStory()
    await c.say('I transferred ₦200,000 yesterday through the mobile app, but the money hasn’t arrived.')
    expect(c.now().asking?.key).toBe('txnRef')
    const reply = await c.say('I don’t have the reference number.')
    expect(reply.startsWith(EN.natural.declined[0])).toBe(true)
    expect(c.now().values.txnRef).toMatchObject({ value: '', skipped: true })
    expect(c.now().asking?.key).not.toBe('txnRef')
  })

  it('E. a distressed customer: calm care, no filler, no promise, and only the next step', async () => {
    const c = await toTheStory()
    const reply = await c.say('My money has disappeared. I don’t know what happened.')
    expect(EN.natural.empathy.some((line) => reply.startsWith(line))).toBe(true)
    expect(reply).not.toMatch(/^(Mm-hmm|Hmm|Well|Right|I see|Okay)\b/)
    expect(reply).not.toMatch(/\b(refund(ed)?|guarantee|promise|get your money back|will be returned|don’t worry)\b/i)
    // Nothing is made up: no amount or date she wasn't given.
    expect(c.now().values.amount?.value).toBeUndefined()
    expect(c.now().values.txnDate?.value).toBeUndefined()
  })

  it('F. the customer cuts in on her question: she stops, and takes “I don’t have one” as the answer', async () => {
    const c = await toTheStory()
    await c.say('I transferred ₦200,000 yesterday through the mobile app, but the money hasn’t arrived.')
    const hers = c
      .now()
      .chat.filter((m) => m.from === 'assistant')
      .map((m) => m.id)
    const question = hers.at(-1)!
    // Cut in while she is saying the reference question itself: she just stops; nothing is said again.
    expect(cutInOn(hers, question, question)).toEqual({})
    const reply = await c.say('I don’t have one.')
    expect(reply.startsWith(EN.natural.declined[0])).toBe(true)
    expect(c.now().values.txnRef).toMatchObject({ skipped: true })
  })
})
