// What is sent to the voice service: the lines Assisa says (her chat lines, read aloud as they are;
// ui/organisms/ChatPanel.tsx). Through a whole conversation, with corrections and the read-back,
// none of them carries a full account number, phone number or home address: only "ending in 4884".
// The one detail said in full is an email the customer said aloud, spelled back once so they can
// check it by ear (README, "A spoken email is spelled back once"). Rules only: nothing is called.
import { describe, expect, it } from 'vitest'
import type { AssistedRequest } from '../../src/types'
import { applyIdentity, applyTurn } from '../../src/features/request/requestOps'
import { opening, respond } from '../../src/features/assistant/agent'
import { speakable } from '../../src/features/voice/speakable'

function newRequest(): AssistedRequest {
  const blank: AssistedRequest = {
    id: 'AR-TEST',
    workflowId: 'txn-complaint',
    branch: 'Yaba Branch',
    staffName: 'A. Johnson',
    createdAt: Date.now(),
    status: 'draft',
    phase: 'greet',
    asking: null,
    chat: [],
    notice: null,
    identity: { state: 'not-checked' },
    narrative: '',
    quarantined: 0,
    values: {},
    version: 0,
    confirmedVersion: null,
    handoff: 'sandbox',
    idempotencyKey: 'test-key',
    audit: [],
  }
  return applyTurn(blank, opening())
}

describe('what Assisa says aloud, through a whole conversation', () => {
  let r = newRequest()
  const say = (text: string, spoken = true) => void (r = applyTurn(r, respond(r, text, undefined, { spoken })))
  say('Speak')
  say('Oyerinde Emmanuel')
  r = applyIdentity(r, 'verified', 'IDV-test')
  say('2059394884')
  say('0902 054 5004')
  say('No, not five four. It is four four.')
  say('Emmanuel Tosin thirty seventeen at gmail dot com')
  say('Yes')
  say('27, Olumorefẹdayo Estate, Ojodu Bridge, Abeokuta, Ogun State')
  say('I made a transfer of 200,000 naira to my friend and it never reached him')
  say('6th of September 2025')
  say('On the mobile app')
  say('I don’t have one')
  say('Refund or reverse it')
  say('My phone number is wrong')
  say('0806 555 0142')
  say('The account number should be 0100984302')
  say('No, that’s all')
  say('Yes, that’s correct')

  /** Every line sent to be spoken, as the voice service gets it (her own examples of a number or an
   *  address, which are nobody's, apart). */
  const lines = r.chat.filter((m) => m.from === 'assistant' && !m.text.startsWith('For example')).map((m) => speakable(m.text))
  /** The same with the spaces and commas between digits taken out ("4 8 8 4" → "4884"). */
  const digits = (line: string) => line.replace(/(\d)[\s,-]+(?=\d)/g, '$1')

  it('the conversation got to the end, with every detail in', () => {
    expect(r.confirmedVersion).toBe(r.version)
    expect(r.values).toMatchObject({ accountNumber: { value: '0100984302' }, phone: { value: '0806 555 0142' }, email: { value: 'emmanueltosin3017@gmail.com' } })
    expect(r.values.address?.value).toContain('Ojodu Bridge')
  })

  it('never a full account number or phone number: only the last four digits', () => {
    for (const line of lines) expect(digits(line)).not.toMatch(/2059394884|0100984302|09020545004|09020445004|08065550142|\d{7,}/)
    expect(lines.some((line) => /ending in 4 8 8 4/.test(line))).toBe(true)
    expect(lines.some((line) => /ends in 0 1 4 2/.test(line))).toBe(true)
  })

  it('never the home address', () => {
    for (const line of lines) expect(line).not.toMatch(/Olumorefẹdayo|Ojodu|Abeokuta/)
  })

  it('the email only where it is spelled back for the customer to check, and nowhere else', () => {
    const withEmail = lines.filter((line) => /emmanueltosin|3, 0, 1, 7|gmail/i.test(line))
    expect(withEmail.length).toBeGreaterThan(0)
    for (const line of withEmail) expect(line).toMatch(/spell (?:it|your email) back/)
  })
})
