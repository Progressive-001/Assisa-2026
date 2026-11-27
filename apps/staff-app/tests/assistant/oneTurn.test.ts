// One-turn understanding by her own rules, with Bank Privacy Mode on (owner's brief §4, §5, §7, §10):
// a whole natural sentence fills every detail it holds, names are kept whole and as said, and she
// asks only for what is missing. Rules only: nothing is called.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import type { AssistedRequest } from '../../src/types'
import { applyIdentity, applyTurn } from '../../src/features/request/requestOps'
import { opening, respond, unsureName } from '../../src/features/assistant/agent'
import { setServerPrivacy } from '../../src/features/privacy/bankMode'
import { fieldState } from '../../src/features/request/fields'
import { linesFor } from '../../src/features/language/lines'

const EN = linesFor('en')

beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 10, 26, 10, 0))
  setServerPrivacy({ bank: true, demoOpen: false })
  vi.stubGlobal('fetch', async () => {
    throw new Error('No network in tests')
  })
})
afterAll(() => {
  setServerPrivacy(null)
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function start(): AssistedRequest {
  const blank = {
    id: 'AR-1', workflowId: 'txn-complaint', branch: 'Yaba Branch', staffName: 'A. Johnson', createdAt: 0, status: 'draft', phase: 'greet', asking: null, chat: [],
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
const CHECKED = '[identity checked]'
function talk(...lines: string[]) {
  let r = start()
  for (const line of lines) {
    if (line === CHECKED) r = applyIdentity(r, 'verified', 'IDV-test')
    else r = applyTurn(r, respond(r, line, undefined, { spoken: true }))
  }
  return r
}
const valueOf = (r: AssistedRequest, key: string) => r.values[key]?.value

const ONE_TURN = 'My name is Oyerinde Emmanuel Oluwatosin, I transferred two million naira yesterday through the mobile app, but the recipient still hasn’t received the money.'

describe('one turn, many details (Bank Privacy Mode)', () => {
  it('the name, complete, with the complaint, amount, date and channel, from one sentence', () => {
    const r = talk('Speak', ONE_TURN)
    expect(valueOf(r, 'customerName')).toBe('Oyerinde Emmanuel Oluwatosin')
    expect(valueOf(r, 'complaintType')).toBe('Transfer not received')
    expect(valueOf(r, 'amount')).toBe('2000000')
    expect(valueOf(r, 'txnDate')).toBe('2026-11-25')
    expect(valueOf(r, 'channel')).toBe('Mobile app')
    // She says she understood, then checks the name: the only thing to settle first.
    expect(lastSaid(r)).toMatch(/^Okay, I understand\. Let’s look into that\. So far I have: transfer not received, ₦2,000,000, on Wed, 25 Nov 2026, on the mobile app\. /)
    expect(r.asking).toMatchObject({ key: 'customerName', mode: 'check' })
  })

  it('then asks only for what is missing: never the amount, day, channel or what happened again', () => {
    const r = talk('Speak', ONE_TURN, 'Yes', CHECKED, '0123456789', '08031234567', 'No', '12 Allen Avenue, Ikeja, Lagos')
    const asked = r.chat
      .filter((m) => m.from === 'assistant')
      .map((m) => m.text)
      .join(' ')
    expect(asked).not.toMatch(/How much|What day|When did|Where did it happen|tell me what happened|surname|first name/i)
    expect(['amount', 'txnDate', 'channel', 'complaintType', 'txnType', 'description']).not.toContain(r.asking?.key)
  })

  it('the brief’s second scenario: name, complaint, amount, date and channel in one turn', () => {
    const r = talk('Speak', 'My name is Oyerinde Emmanuel Oluwatosin. I transferred two million naira yesterday through the mobile app and the recipient has not received it.')
    expect(valueOf(r, 'customerName')).toBe('Oyerinde Emmanuel Oluwatosin')
    expect([valueOf(r, 'complaintType'), valueOf(r, 'amount'), valueOf(r, 'txnDate'), valueOf(r, 'channel')]).toEqual(['Transfer not received', '2000000', '2026-11-25', 'Mobile app'])
  })

  it('the same meaning whatever the order (§7)', () => {
    const toStory = ['Speak', 'Ada Eze', 'Yes', CHECKED, '0123456789', '08031234567', 'No', '12 Allen Avenue, Ikeja, Lagos']
    const said = [
      'The recipient hasn’t received the two million naira I transferred yesterday from my mobile app.',
      'Yesterday I sent two million to the person using the app, but the money hasn’t arrived.',
      'I transferred two million naira yesterday on the mobile app, but the person has not received it.',
    ]
    const read = said.map((s) => {
      const r = talk(...toStory, s)
      return ['complaintType', 'amount', 'txnDate', 'channel'].map((k) => valueOf(r, k))
    })
    expect(read[0]).toEqual(['Transfer not received', '2000000', '2026-11-25', 'Mobile app'])
    expect(read[1]).toEqual(read[0])
    expect(read[2]).toEqual(read[0])
    // Without an amount: the same complaint, day and channel, and she asks for the amount.
    const r = talk(...toStory, 'I made a transfer yesterday through the app, it was successful on my side but the person hasn’t received it.')
    expect(['complaintType', 'txnDate', 'channel'].map((k) => valueOf(r, k))).toEqual(['Transfer not received', '2026-11-25', 'Mobile app'])
    expect(r.asking?.key).toBe('amount')
  })
})

describe('names: whole, as said, and confirmed by the customer', () => {
  for (const name of ['Oyerinde Emmanuel Oluwatosin', 'Chukwuemeka Okonkwo-Eze', 'Aisha Abdullahi Bello', 'Siobhán O’Connell', 'Nguyen Thi Minh', 'Zyxwq Plorbath']) {
    it(`“${name}” is kept exactly as said, never changed into a more familiar name`, () => {
      const r = talk('Speak', `My name is ${name}`)
      expect(valueOf(r, 'customerName')).toBe(name)
      expect(r.asking).toMatchObject({ key: 'customerName', mode: 'check' })
      // Not confirmed until the customer says so.
      expect(fieldState(r.values.customerName)).toBe('Captured')
    })
  }

  it('one she can’t be sure of is shown, and she asks for it spelled or typed', () => {
    const r = talk('Speak', 'My name is Ade Bayo Waeze')
    // As heard: not joined into "Adebayo", not turned into "Nwaeze".
    expect(valueOf(r, 'customerName')).toBe('Ade Bayo Waeze')
    expect(lastSaid(r)).toBe(EN.nameSpellOrType)
    expect(r.asking).toMatchObject({ key: 'customerName', mode: 'check', prefill: 'Ade Bayo Waeze' })
    expect(unsureName('Ade Bayo Waeze')).toBe(true)
    expect(unsureName('Oyerinde Emmanuel Oluwatosin')).toBe(false)
  })

  it('only a plain yes confirms it', () => {
    const r = talk('Speak', 'My name is Oyerinde Emmanuel Oluwatosin', 'Yes')
    expect(r.values.customerName?.value).toBe('Oyerinde Emmanuel Oluwatosin')
    expect(r.phase).toBe('identity')
  })
})

describe('where a detail stands, in words (no percentages)', () => {
  it('Captured, Needs confirmation, Confirmed, Corrected, Missing', () => {
    expect(fieldState(undefined)).toBe('Missing')
    expect(fieldState({ value: 'x', source: 'customer', at: 0 })).toBe('Captured')
    expect(fieldState({ value: 'x', source: 'ai-inferred', confidence: 0.6, at: 0 })).toBe('Needs confirmation')
    expect(fieldState({ value: 'x', source: 'customer', checked: true, at: 0 })).toBe('Confirmed')
    expect(fieldState({ value: 'x', source: 'customer', corrected: true, at: 0 })).toBe('Corrected')
    expect(fieldState({ value: 'x', source: 'ai-inferred', at: 0 }, { version: 3, confirmedVersion: 3 })).toBe('Confirmed')
  })
})
