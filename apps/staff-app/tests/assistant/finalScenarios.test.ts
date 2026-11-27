// The owner's seven test scenarios (Final_Voice_Agent_One_Voice.md, §21), with Bank Privacy Mode ON:
// her own rules, on-device listening, one voice. Synthetic data only; nothing is called (any network
// use fails the test). Audio scenarios use the simulated bank hall (tests/voice/room.ts).
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AssistedRequest } from '../../src/types'
import { applyIdentity, applyTurn } from '../../src/features/request/requestOps'
import { opening, respond } from '../../src/features/assistant/agent'
import { interpret, wantsAI } from '../../src/features/assistant/interpret'
import { conversePayload } from '../../src/features/assistant/converse'
import { bankPrivacyMode, mustStayOnDevice, setServerPrivacy } from '../../src/features/privacy/bankMode'
import { isApprovedLine } from '../../src/features/privacy/approvedLines'
import { oneVoiceSpeech } from '../../src/features/voice/tts/oneVoice'
import * as browserVoice from '../../src/features/voice/tts/browserVoice'
import { speakable } from '../../src/features/voice/speakable'
import { cutInOn } from '../../src/features/voice/cutIn'
import { FocusSession } from '../../src/features/voice/focus/session'
import { linesFor } from '../../src/features/language/lines'
import { WORKFLOW } from '../../src/data/workflow'
import { clip, far, listen, mix, resetNoise, secondsOf } from '../voice/room'

const EN = linesFor('en')
const sent: string[] = []

beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 10, 26, 10, 0))
  setServerPrivacy({ bank: true, demoOpen: false, replies: true })
  vi.stubGlobal('fetch', async (url: unknown) => {
    sent.push(String(url))
    throw new Error('No network in tests')
  })
})
beforeEach(() => resetNoise(7))
afterEach(() => expect(sent).toEqual([]))
afterAll(() => {
  setServerPrivacy(null)
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function start(): AssistedRequest {
  const blank = {
    id: 'AR-21', workflowId: 'txn-complaint', branch: 'Yaba Branch', staffName: 'A. Johnson', createdAt: 0, status: 'draft', phase: 'greet', asking: null, chat: [],
    notice: null, identity: { state: 'not-checked' }, narrative: '', quarantined: 0, values: {}, version: 0, confirmedVersion: null, handoff: 'sandbox', idempotencyKey: 'k', audit: [],
  } as unknown as AssistedRequest
  return applyTurn(blank, opening())
}
const lastSaid = (r: AssistedRequest) => {
  const i = r.chat.map((m) => m.from).lastIndexOf('customer')
  return r.chat
    .slice(i + 1)
    .filter((m) => m.from === 'assistant')
    .map((m) => m.text)
    .join(' ')
}
async function talk(...lines: string[]) {
  let r = start()
  for (const line of lines) {
    if (line === '[identity checked]') {
      r = applyIdentity(r, 'verified', 'IDV-test')
      continue
    }
    // Never the understanding model in this mode.
    expect(wantsAI(r)).toBe(false)
    expect(await interpret(r, line)).toBeUndefined()
    r = applyTurn(r, respond(r, line, undefined, { spoken: true }))
  }
  return r
}
/** What her one voice says of a message: approved fixed lines only. */
const voiceSays = (text: string, names: string[] = []) => {
  const { text: said } = oneVoiceSpeech(speakable(text), { forms: [WORKFLOW], names })
  if (said) expect(isApprovedLine(said, [WORKFLOW]), said).toBe(true)
  return said
}

describe('§21, with Bank Privacy Mode on', () => {
  it('is Bank Privacy Mode: everything stays on the device', () => {
    expect(bankPrivacyMode()).toBe(true)
    expect(mustStayOnDevice()).toBe(true)
  })

  it('1. Name: “My name is Oyerinde Emmanuel Oluwatosin.” → the complete name in one turn', async () => {
    const r = await talk('Speak', 'My name is Oyerinde Emmanuel Oluwatosin.')
    expect(r.values.customerName?.value).toBe('Oyerinde Emmanuel Oluwatosin')
    expect(lastSaid(r)).not.toMatch(/surname|first name/i)
    expect(voiceSays(lastSaid(r), ['Oyerinde Emmanuel Oluwatosin'])).not.toMatch(/Oyerinde|Emmanuel|Oluwatosin/)
  })

  it('2. Multiple fields: name, complaint, amount, date and channel in one turn', async () => {
    const r = await talk('Speak', 'My name is Oyerinde Emmanuel Oluwatosin. I transferred two million naira yesterday through the mobile app and the recipient has not received it.')
    expect(r.values.customerName?.value).toBe('Oyerinde Emmanuel Oluwatosin')
    expect(['complaintType', 'amount', 'txnDate', 'channel'].map((k) => r.values[k]?.value)).toEqual(['Transfer not received', '2000000', '2026-11-25', 'Mobile app'])
    // Said in her voice without the amount or the date: those are on the screen.
    expect(voiceSays(lastSaid(r), ['Oyerinde Emmanuel Oluwatosin'])).not.toMatch(/million|2,000,000|25|Nov|yesterday/i)
  })

  it('3. Background noise: the customer speaks while someone else talks nearby → the customer is heard, the other voice is not taken', async () => {
    // The listening side: the customer's voice learned, a staff member farther off is cut out.
    const session = new FocusSession()
    for (const name of ['zira-name', 'zira-story']) listen(mix(secondsOf(clip(name)) + 0.8, [clip(name), 0.3]), { session }).result?.commit()
    const amount = clip('zira-amount')
    const talkEnds = 0.3 + secondsOf(amount)
    const { result } = listen(mix(talkEnds + 4, [amount, 0.3], [far(clip('david-network'), -9), talkEnds + 0.5]), { session })
    expect(result?.heard.focus).toBe('customer')
    expect((result?.audio.length ?? 0) / 16000).toBeLessThan(secondsOf(amount) + 1.0)
    // The understanding side: "Please go to counter three" while she asks the amount is not ₦3.
    const r = await talk('Speak', 'Ada Eze', 'Yes', '[identity checked]', '0123456789', '08031234567', 'No', '12 Allen Avenue, Ikeja, Lagos', 'I made a transfer yesterday but the person has not received it.')
    expect(r.asking?.key).toBe('amount')
    const after = applyTurn(r, respond(r, 'Please go to counter three.', undefined, { spoken: true, heard: { focus: 'customer', overlap: false, ignoredMs: 0 } }))
    expect(after.values.amount).toBeUndefined()
    expect(after.chat.at(-1)?.text).toBe(EN.unclear)
  })

  it('4. Interrupt: Assisa speaking, the customer cuts in → she stops and listens, and takes their answer', async () => {
    const r = await talk('Speak', 'Ada Eze', 'Yes', '[identity checked]', '0123456789', '08031234567', 'No', '12 Allen Avenue, Ikeja, Lagos', 'I transferred ₦200,000 yesterday through the mobile app, but the money hasn’t arrived.')
    const hers = r.chat.filter((m) => m.from === 'assistant').map((m) => m.id)
    expect(cutInOn(hers, hers.at(-1)!, hers.at(-1)!)).toEqual({})
    const after = applyTurn(r, respond(r, 'I don’t have one.', undefined, { spoken: true }))
    expect(after.values.txnRef).toMatchObject({ skipped: true })
    // With one voice (her Web Audio voice), the device voice that couldn't be cut in on is gone.
    expect('hasInstalledVoice' in browserVoice).toBe(false)
  })

  it('5. Unknown name: shown as a candidate and confirmed by the customer; never silently corrected', async () => {
    let r = await talk('Speak', 'My name is Ade Bayo Waeze')
    expect(r.values.customerName?.value).toBe('Ade Bayo Waeze')
    expect(r.asking).toMatchObject({ key: 'customerName', mode: 'check', prefill: 'Ade Bayo Waeze' })
    expect(lastSaid(r)).toBe(EN.nameSpellOrType)
    r = applyTurn(r, respond(r, 'Ade Bayo Waeze'))
    expect(r.values.customerName?.value).toBe('Ade Bayo Waeze')
    expect(r.phase).not.toBe('name')
  })

  it('6. Personal data in a story → stays local: never in what goes to the voice or the reply service', async () => {
    const story = 'I sent ₦200,000 to my brother, his number is 0803 123 4567 and my account is 2059394884, email ada.eze@example.com, and it never reached him.'
    const r = await talk('Speak', 'Ada Eze', 'Yes', '[identity checked]', '2059394884', '08031234567', 'No', '12 Allen Avenue, Ikeja, Lagos', story)
    for (const m of r.chat.filter((x) => x.from === 'assistant')) expect(voiceSays(m.text, ['Ada Eze'])).not.toMatch(/0803|2059|4884|5004|ada\.eze|200,000|Allen/)
    const out = JSON.stringify(conversePayload(r, story))
    expect(out).not.toMatch(/0803|123 4567|2059394884|ada\.eze|200,000|Ada|Eze|Allen/)
  })

  it('7. Voice output: referring to personal information, the same voice says it is on the screen; no second voice', () => {
    const said = voiceSays(EN.readbackIs({ label: 'email address', value: 'ada.eze@example.com' }))
    expect([EN.natural.onScreen, EN.aboutDetailOnScreen({ label: 'email address' })].flat()).toContain(said)
    expect(voiceSays(EN.endsInCheck({ label: 'account number', digits: '4 8 8 4' }))).toBe('Is the account number on the screen right?')
  })
})
