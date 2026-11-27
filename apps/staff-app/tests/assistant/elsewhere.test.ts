// Words that don't fit her question are not taken as the answer (owner's brief §9): "Please go to
// counter three" while she asks the amount is not ₦3, whoever's voice it was. Rules only.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import type { AssistedRequest } from '../../src/types'
import { applyIdentity, applyTurn } from '../../src/features/request/requestOps'
import { opening, respond } from '../../src/features/assistant/agent'
import { directsElsewhere } from '../../src/features/assistant/elsewhere'
import { setServerPrivacy } from '../../src/features/privacy/bankMode'
import { linesFor } from '../../src/features/language/lines'

const EN = linesFor('en')

beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 10, 26, 10, 0))
  setServerPrivacy({ bank: true, demoOpen: false })
})
afterAll(() => {
  setServerPrivacy(null)
  vi.useRealTimers()
})

function askingAmount(): AssistedRequest {
  const blank = {
    id: 'AR-2', workflowId: 'txn-complaint', branch: 'Yaba Branch', staffName: 'A. Johnson', createdAt: 0, status: 'draft', phase: 'greet', asking: null, chat: [],
    notice: null, identity: { state: 'not-checked' }, narrative: '', quarantined: 0, values: {}, version: 0, confirmedVersion: null, handoff: 'sandbox', idempotencyKey: 'k', audit: [],
  } as unknown as AssistedRequest
  let r = applyTurn(blank, opening())
  for (const line of ['Speak', 'Ada Eze', 'Yes', '', '0123456789', '08031234567', 'No', '12 Allen Avenue, Ikeja, Lagos', 'I made a transfer yesterday but the person has not received it.']) {
    r = line ? applyTurn(r, respond(r, line, undefined, { spoken: true })) : applyIdentity(r, 'verified', 'IDV-test')
  }
  return r
}

describe('an answer that does not fit the question', () => {
  it('knows directions in a branch from answers', () => {
    for (const s of ['Please go to counter three.', 'Go to counter 3', 'Next customer, window two', 'Please wait, I’m coming', 'Come this way']) expect(directsElsewhere(s), s).toBe(true)
    for (const s of ['Two hundred thousand naira', '50k', 'Yesterday', '0803 123 4567', 'It was three thousand']) expect(directsElsewhere(s), s).toBe(false)
  })

  for (const heard of [undefined, { focus: 'customer' as const, overlap: false, ignoredMs: 0 }]) {
    it(`asked the amount, “Please go to counter three” is not ₦3 (${heard ? 'her learned voice' : 'voice not learned yet'}): she asks again`, () => {
      const r = askingAmount()
      expect(r.asking?.key).toBe('amount')
      const after = applyTurn(r, respond(r, 'Please go to counter three.', undefined, { spoken: true, heard }))
      expect(after.values.amount).toBeUndefined()
      expect(after.asking?.key).toBe('amount')
      expect(after.chat.at(-1)?.text).toBe(EN.unclear)
      // The customer then answers: taken as usual.
      const answered = applyTurn(after, respond(after, 'Two hundred thousand naira', undefined, { spoken: true, heard }))
      expect(answered.values.amount?.value).toBe('200000')
    })
  }

  it('a story may mention a counter: it is still their story', () => {
    const blank = askingAmount()
    const r = applyTurn(blank, respond(blank, 'I paid two hundred thousand naira at counter three', undefined, { spoken: true }))
    expect(r.values.amount?.value).toBe('200000')
  })
})
