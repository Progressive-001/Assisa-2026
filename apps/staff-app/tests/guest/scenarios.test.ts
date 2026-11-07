// Every demo situation's "Try saying" line is understood by Assisa's own rules (no AI needed),
// so a visitor who taps it always gets a good first answer.
import { describe, expect, it } from 'vitest'
import type { AssistedRequest, FieldValue } from '../../src/types'
import { respond } from '../../src/features/assistant/agent'
import { lineFor, SCENARIOS, situationsFor, storyFor, titleFor } from '../../src/features/guest/scenarios'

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
  for (const s of situationsFor('pidgin')) {
    it(`“${s.title}” in Pidgin: the line gives what happened and the amount`, () => {
      const line = lineFor(s, 'pidgin')
      expect(line === s.tryLine && !s.pidgin).toBe(false) // a real Pidgin line, not the English one
      const got = Object.fromEntries((respond(atStory(s.details[0].value), line).values ?? []).map((u) => [u.key, u.value.value]))
      const english = Object.fromEntries((respond(atStory(s.details[0].value), s.tryLine).values ?? []).map((u) => [u.key, u.value.value]))
      expect(got.complaintType).toBe(english.complaintType)
      expect(got.amount).toBe(english.amount)
    })
  }
  it('English offers the English situations; Pidgin offers them all, its own first', () => {
    expect(situationsFor('english').map((s) => s.id)).toEqual(['transfer', 'twice', 'atm'])
    expect(situationsFor('pidgin').map((s) => s.id)).toEqual(['pidgin', 'transfer', 'twice', 'atm'])
    expect(lineFor(SCENARIOS[0], 'english')).toBe(SCENARIOS[0].tryLine)
  })
  it('the amount on each card is the one in its story, in both languages', () => {
    for (const s of SCENARIOS) {
      expect(s.story).toContain(s.amount)
      expect(storyFor(s, 'pidgin')).toContain(s.amount)
    }
  })
  it('in Pidgin, every situation has a Pidgin title and story', () => {
    for (const s of situationsFor('pidgin')) {
      if (s.pidgin) continue // written in Pidgin already
      expect(titleFor(s, 'pidgin')).not.toBe(s.title)
      expect(storyFor(s, 'pidgin')).not.toBe(s.story)
    }
    expect(titleFor(SCENARIOS[0], 'english')).toBe(SCENARIOS[0].title)
  })
  it('every situation has the details Assisa asks for', () => {
    for (const s of SCENARIOS) expect(s.details.map((d) => d.label)).toEqual(['Name', 'Phone', 'Account', 'Address'])
  })
})
