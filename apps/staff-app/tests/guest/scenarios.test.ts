// Every demo situation's "Try saying" line is understood by Assisa's own rules (no paid service
// needed), in English and in Pidgin, so a visitor who taps it always gets a good first answer.
import { describe, expect, it } from 'vitest'
import type { AssistedRequest, FieldValue } from '../../src/types'
import { respond } from '../../src/features/assistant/agent'
import { speaking } from '../../src/features/language/lines'
import { lineFor, SCENARIOS, storyFor, titleFor } from '../../src/features/guest/scenarios'

const v = (value: string): FieldValue => ({ value, source: 'customer', at: 1 })
const atStory = (name: string, language?: 'pcm') => ({ phase: 'story', values: { customerName: v(name) }, asking: null, chat: [], ...(language ? { language } : {}) }) as unknown as AssistedRequest
const heard = (s: (typeof SCENARIOS)[number], lang: 'en' | 'pcm') =>
  Object.fromEntries((speaking(lang, () => respond(atStory(s.details[0].value, lang === 'pcm' ? 'pcm' : undefined), lineFor(s, lang))).values ?? []).map((u) => [u.key, u.value.value]))

describe('demo situations', () => {
  it('are the four the kiosk offers, in order: transfer, charged twice, ATM, money not recognised', () => {
    expect(SCENARIOS.map((s) => s.id)).toEqual(['transfer', 'twice', 'atm', 'unknown'])
  })
  for (const s of SCENARIOS) {
    it(`“${s.title}”: the try-saying line gives what happened and the amount, in English and in Pidgin`, () => {
      const en = heard(s, 'en')
      const pcm = heard(s, 'pcm')
      expect(en.complaintType).toBeTruthy()
      expect(Number(en.amount)).toBeGreaterThan(0)
      expect(pcm.complaintType).toBe(en.complaintType)
      expect(pcm.amount).toBe(en.amount)
    })
  }
  it('money not recognised is understood as money taken without the customer, in both languages', () => {
    const s = SCENARIOS.find((x) => x.id === 'unknown')!
    expect(heard(s, 'en')).toMatchObject({ complaintType: 'Unrecognised debit', amount: '45000' })
    expect(heard(s, 'pcm')).toMatchObject({ complaintType: 'Unrecognised debit', amount: '45000' })
  })
  it('the amount on each tile is the one in its story, in both languages', () => {
    for (const s of SCENARIOS) {
      expect(s.story).toContain(s.amount)
      expect(storyFor(s, 'pcm')).toContain(s.amount)
    }
  })
  it('in Pidgin, every situation has its own title, story and line', () => {
    for (const s of SCENARIOS) {
      expect(titleFor(s, 'pcm')).not.toBe(s.title)
      expect(storyFor(s, 'pcm')).not.toBe(s.story)
      expect(lineFor(s, 'pcm')).not.toBe(s.tryLine)
    }
    expect(titleFor(SCENARIOS[0], 'en')).toBe(SCENARIOS[0].title)
  })
  it('every situation has the details Assisa asks for', () => {
    // Email too: she asks for one, and a made-up person's address must be ready to tap like the
    // rest, or the visitor has to invent one themselves — the one thing these exist to avoid.
    for (const s of SCENARIOS) expect(s.details.map((d) => d.label)).toEqual(['Name', 'Email', 'Phone', 'Account', 'Address'])
  })
})
