// Every demo situation's "Try saying" line is understood by Assisa's own rules (no AI needed),
// so a visitor who taps it always gets a good first answer.
import { describe, expect, it } from 'vitest'
import type { AssistedRequest, FieldValue } from '../../src/types'
import { respond } from '../../src/features/assistant/agent'
import { SCENARIOS } from '../../src/features/guest/scenarios'

const v = (value: string): FieldValue => ({ value, source: 'customer', at: 1 })
const atStory = (name: string) => ({ phase: 'story', values: { customerName: v(name) }, asking: null, chat: [] }) as unknown as AssistedRequest

describe('demo situations', () => {
  for (const s of SCENARIOS) {
    it(`“${s.title}”: the try-saying line gives what happened and the amount`, () => {
      const turn = respond(atStory(s.details[0].value), s.tryLine)
      const got = Object.fromEntries((turn.values ?? []).map((u) => [u.key, u.value.value]))
      expect(got.complaintType).toBeTruthy()
      expect(Number(got.amount)).toBeGreaterThan(0)
    })
  }
  it('one situation is in Pidgin, and it is understood as money taken without the customer', () => {
    const pidgin = SCENARIOS.find((s) => s.pidgin)!
    const got = Object.fromEntries((respond(atStory('Chinedu Eze'), pidgin.tryLine).values ?? []).map((u) => [u.key, u.value.value]))
    expect(got.complaintType).toBe('Unrecognised debit')
    expect(got.amount).toBe('45000')
  })
  it('every situation has the details Assisa asks for', () => {
    for (const s of SCENARIOS) expect(s.details.map((d) => d.label)).toEqual(['Name', 'Phone', 'Account', 'Address'])
  })
})
