// The buttons under Assisa's question are said aloud after it, so a customer who can't read them hears
// the choices too; never for yes-or-no buttons, and never twice.
import { describe, expect, it } from 'vitest'
import type { AssistedRequest } from '../../src/types'
import { choicesSaid } from '../../src/features/assistant/choicesSaid'

const ask = (key: string, text: string, language?: 'en' | 'pcm', mode: 'ask' | 'check' = 'ask'): AssistedRequest =>
  ({
    id: 'AR-CH', workflowId: 'txn-complaint', branch: 'Yaba Branch', staffName: 'A', createdAt: 1, status: 'draft', phase: 'ask', asking: { key, mode },
    chat: [{ id: 7, from: 'assistant', text, at: 1 }], notice: null, identity: { state: 'not-checked' }, narrative: '', quarantined: 0, values: {}, version: 0,
    confirmedVersion: null, handoff: 'sandbox', idempotencyKey: 'k', audit: [], ...(language && { language }),
  }) as AssistedRequest

describe('choices said aloud', () => {
  it('after a question with options to tap', () => {
    expect(choicesSaid(ask('complaintType', 'Okay, which of these best describes what happened?'), 7)).toBe(
      'Is it Unrecognised debit; Debited twice; Transfer not received; ATM debited, no cash; Someone tricked me (scam); or Something else?',
    )
  })
  it('in Pidgin', () => {
    expect(choicesSaid(ask('complaintType', 'Okay, which one for these one be wetin happen?', 'pcm'), 7)).toMatch(/^Na Unrecognised debit; /)
  })
  it('not when the question already names them, not for yes or no, not after an older message', () => {
    expect(choicesSaid(ask('txnType', 'Was it a transfer, a card payment, an ATM withdrawal, a bill or airtime payment, or something else?'), 7)).toBe('')
    expect(choicesSaid(ask('complaintType', 'Just to check, is that right?', undefined, 'check'), 7)).toBe('')
    expect(choicesSaid(ask('complaintType', 'Okay, which of these best describes what happened?'), 6)).toBe('')
  })
})
