// A made-up situation is filled in one question and one tap at a time (24 Nov 2026).
//
// The visitor watches the form fill in: Assisa asks for each detail in turn, and the demo offers
// that made-up person's answer to tap. That needs an answer ready for *every* question she asks —
// and the email was missing, so the one optional contact was the one thing a visitor had to invent
// themselves, which is exactly what the made-up details exist to prevent.
//
// The other half of the rule: the details are not written onto the form up front. A form that
// arrives already full shows nothing being filled in.
import { describe, expect, it } from 'vitest'
import { SCENARIOS } from '../../src/features/guest/scenarios'
import { answerFor, askedDetail } from '../../src/features/guest/kioskDemo'
import type { AssistedRequest } from '../../src/types'

const at = (phase: string, key?: string) =>
  ({ id: 'x', workflowId: 'txn-complaint', values: {}, chat: [], phase, ...(key ? { asking: { key, mode: 'ask' } } : {}), audit: [] }) as unknown as AssistedRequest

/** Every detail the demo's conversation can ask about the made-up person. */
const QUESTIONS = [
  { phase: 'name', key: undefined },
  { phase: 'ask', key: 'email' },
  { phase: 'ask', key: 'phone' },
  { phase: 'ask', key: 'accountNumber' },
  { phase: 'ask', key: 'address' },
]

describe('every question has a made-up answer to tap', () => {
  for (const [i, s] of SCENARIOS.entries()) {
    it(`situation ${i + 1}: ${s.title}`, () => {
      for (const q of QUESTIONS) {
        const d = askedDetail(at(q.phase, q.key), s)
        expect(d, `${q.phase}/${q.key ?? '-'} has nothing to tap`).toBeDefined()
        expect(answerFor(d!).length).toBeGreaterThan(0)
      }
    })
  }

  it('the answer offered is the one for the question asked, not another detail', () => {
    const s = SCENARIOS[0]
    const of = (label: string) => s.details.find((d) => d.label === label)!.value
    expect(askedDetail(at('name'), s)?.value).toBe(of('Name'))
    expect(askedDetail(at('ask', 'email'), s)?.value).toBe(of('Email'))
    expect(askedDetail(at('ask', 'phone'), s)?.value).toBe(of('Phone'))
    expect(askedDetail(at('ask', 'accountNumber'), s)?.value).toBe(of('Account'))
    expect(askedDetail(at('ask', 'address'), s)?.value).toBe(of('Address'))
  })

  it('the name is said as the customer would say it', () => {
    const s = SCENARIOS[0]
    expect(answerFor(askedDetail(at('name'), s)!)).toMatch(/^My name is /)
    // The rest are given as they are: a phone or an account number is just the number.
    expect(answerFor(askedDetail(at('ask', 'phone'), s)!)).not.toMatch(/^My /)
  })

  it('gives nothing to tap while she is still thinking, or when the question is not about them', () => {
    // Mid-turn: nothing to answer yet.
    expect(askedDetail({ ...at('ask', 'email'), pending: 'x' } as never, SCENARIOS[0])).toBeUndefined()
    // A question with answers of its own to tap under it (where it happened): no made-up detail applies.
    expect(askedDetail(at('ask', 'channel'), SCENARIOS[0])).toBeUndefined()
    // How much and when are made up with the situation, for a visitor who is asked them (they typed
    // their own sentence instead of tapping the situation's): tests/guest/nextAnswer.test.ts.
    expect(askedDetail(at('ask', 'amount'), SCENARIOS[0])?.value).toBe(SCENARIOS[0].amount)
  })

  it('every made-up detail is invented, on an example domain', () => {
    for (const s of SCENARIOS) {
      for (const d of s.details) {
        if (d.label === 'Email') expect(d.value).toMatch(/@example\.com$/)
        expect(d.value).not.toMatch(/@gmail|@yahoo|@outlook/i)
      }
    }
  })
})
