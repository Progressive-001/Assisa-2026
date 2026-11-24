// Assisa names the upload box herself (24 Nov 2026). The box sat under the tiles with no mention of
// it, so a visitor who came with their own form had no way to know they could bring it. She now
// says so as part of the demo's first question — and hears "upload my own form" as that choice,
// rather than falling through to "Sorry, I didn't catch that".
import { describe, expect, it } from 'vitest'
import { cameForChoicesWithUpload, OWN_FORM_WORDS } from '../../src/features/guest/kioskDemo'
import { linesFor } from '../../src/features/language/lines'

describe('Assisa mentions the upload box', () => {
  for (const lang of ['en', 'pcm'] as const) {
    it(`says it in ${lang}, in words a visitor would use`, () => {
      const T = linesFor(lang)
      expect(T.demoOwnFormSaid).toMatch(/form/i)
      expect(T.demoOwnFormSaid.toLowerCase()).toContain('upload')
      expect(T.demoOwnFormSaid).not.toMatch(/OPENAI|API_KEY|\.env|localhost/)
    })
  }

  it('offers it as a choice after the tiles, so the microphone can reach it', () => {
    const T = linesFor('en')
    const choices = cameForChoicesWithUpload('en')
    // The money problem first (the common case), then the upload box last.
    expect(choices[0].label).toBe(T.demoMoneyTitle)
    expect(choices.at(-1)?.label).toBe(T.demoOwnFormTitle)
    expect(choices.at(-1)?.words).toContain('upload')
  })

  it('keeps the forms it is given, between the two ends', () => {
    const forms = [
      { id: 'f1', name: 'Loan request', fields: [] },
      { id: 'f2', name: 'Account opening', fields: [] },
    ] as never
    const choices = cameForChoicesWithUpload('en', forms)
    expect(choices.map((c) => c.label)).toEqual([linesFor('en').demoMoneyTitle, 'Loan request', 'Account opening', linesFor('en').demoOwnFormTitle])
  })

  it('the words are ordinary, not a developer’s', () => {
    for (const w of OWN_FORM_WORDS) expect(w).not.toMatch(/OPENAI|API|\.env|png|pdf/i)
  })
})
