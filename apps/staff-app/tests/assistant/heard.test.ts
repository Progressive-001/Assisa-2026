// Conversation-aware acceptance (Focused Listening Plan §6 capability 5, §7, Phase 3): what the
// engine does with speech that listening wasn't sure was the customer's. No services are called.
import { describe, expect, it } from 'vitest'
import type { AssistedRequest, FieldValue } from '../../src/types'
import { respond } from '../../src/features/assistant/agent'
import { applyTurn } from '../../src/features/request/requestOps'
import { setGuest } from '../../src/features/guest/guest'
import type { Heard } from '../../src/features/voice/focus/turn'

const v = (value: string): FieldValue => ({ value, source: 'customer', at: 1 })
const req = (phase: AssistedRequest['phase'], values: AssistedRequest['values'], asking: AssistedRequest['asking'] = null, unclearHeard = 0) =>
  ({ phase, values, asking, chat: [], audit: [], unclearHeard }) as unknown as AssistedRequest

const known = { customerName: v('Ada Okafor'), complaintType: v('Transfer not received') }
const askAmount = req('ask', known, { key: 'amount', mode: 'ask' })
const unsure: Heard = { focus: 'unsure', overlap: false, ignoredMs: 0 }
const overlapping: Heard = { focus: 'customer', overlap: true, ignoredMs: 0 }
const customer: Heard = { focus: 'customer', overlap: false, ignoredMs: 0 }
const spoken = (heard: Heard) => ({ spoken: true, heard })

describe('speech that may not be the customer’s', () => {
  it('“Please go to counter four”, asked for the amount, is not taken: Assisa asks again', () => {
    const t = respond(askAmount, 'Please go to counter four.', undefined, spoken(unsure))
    expect(t.values ?? []).toEqual([])
    expect(t.say).toEqual(['Sorry, I didn’t catch that clearly. Could you say it again, please?'])
    expect(t.phase).toBe('ask')
    expect(t.asking).toEqual(askAmount.asking)
    // Not shown in the conversation: it may be someone else's words.
    expect(t.customerText).toBeUndefined()
  })

  it('a real answer is still taken, even when the voice was unclear (deterministic checks decide)', () => {
    const t = respond(askAmount, 'Two million naira.', undefined, spoken(unsure))
    expect(t.values?.find((u) => u.key === 'amount')?.value.value).toBe('2000000')
    expect(t.unclear).toBe(0)
  })

  it('overlapping voices are treated the same way', () => {
    const t = respond(askAmount, 'counter four next customer', undefined, spoken(overlapping))
    expect(t.say[0]).toMatch(/didn’t catch that clearly/)
  })

  it('after two unclear tries, Assisa offers typing (and the staff member)', () => {
    const second = respond(req('ask', known, { key: 'amount', mode: 'ask' }, 1), 'go to counter four', undefined, spoken(unsure))
    expect(second.unclear).toBe(2)
    expect(second.say[0]).toMatch(/type your answer below, or the staff member can help you/)
  })

  it('in the guest demo, the offer doesn’t mention a staff member', () => {
    setGuest(true)
    try {
      const t = respond(req('ask', known, { key: 'amount', mode: 'ask' }, 1), 'go to counter four', undefined, spoken(unsure))
      expect(t.say[0]).toMatch(/type your answer below\. Or try again/)
      expect(t.say[0]).not.toMatch(/staff/)
    } finally {
      setGuest(false)
    }
  })

  // Changed with the owner's brief of 27 Nov 2026 (§9): words directing people ("counter four") are
  // never an amount, even in the customer's own voice. Before, they were noted as ₦4.
  it('the customer’s own voice: a direction is still not an amount, and she asks again', () => {
    const t = respond(askAmount, 'Please go to counter four.', undefined, spoken(customer))
    expect(t.values ?? []).toEqual([])
    expect(t.say[0]).toMatch(/didn’t catch that clearly/)
  })

  it('typed answers are never second-guessed', () => {
    const t = respond(askAmount, 'Please go to counter four.')
    expect(t.say[0]).not.toMatch(/didn’t catch that clearly/)
  })

  it('a story that is unclear and isn’t a story is not stored as the description', () => {
    const t = respond(req('story', { customerName: v('Ada Okafor') }), 'next customer please', undefined, spoken(unsure))
    expect(t.values ?? []).toEqual([])
    expect(t.narrative).toBeUndefined()
    expect(t.say[0]).toMatch(/didn’t catch that clearly/)
  })

  it('the request remembers the count, notes it for staff (no words kept), and resets once understood', () => {
    let r = { ...askAmount, chat: [], audit: [], version: 1, values: { ...known } } as unknown as AssistedRequest
    r = applyTurn(r, respond(r, 'go to counter four', undefined, spoken(unsure)))
    expect(r.unclearHeard).toBe(1)
    expect(r.audit.at(-1)).toMatchObject({ action: 'Asked the customer to repeat' })
    expect(JSON.stringify(r.audit)).not.toMatch(/counter/)
    expect(r.chat.some((m) => m.from === 'customer')).toBe(false)
    r = applyTurn(r, respond(r, 'Two million naira', undefined, spoken(customer)))
    expect(r.unclearHeard).toBe(0)
  })
})

describe('amounts from a voice that may not be the customer’s', () => {
  const take = (said: string) => respond(askAmount, said, undefined, spoken(unsure)).values?.find((u) => u.key === 'amount')?.value.value
  it('are taken when said as amounts', () => {
    expect(take('Two million naira.')).toBe('2000000')
    expect(take('N50,000')).toBe('50000')
    expect(take('It was 250k')).toBe('250000')
    expect(take('fifty thousand')).toBe('50000')
    expect(take('4500')).toBe('4500')
  })
  it('are not taken from a number said in passing', () => {
    expect(take('Please go to counter four.')).toBeUndefined()
    expect(take('Next customer, window 3 is free now')).toBeUndefined()
  })
})
