// Assisa's OpenAI voice profile: one place, applied to every line, and the same voices on both sides.
import { describe, expect, it } from 'vitest'
import { DEFAULT_OPENAI_VOICE, OPENAI_VOICES, openaiVoice } from '../../server/voiceProfile.ts'
import { ASSISA_VOICE_PROFILE, PIDGIN_ACCENT, PIDGIN_DELIVERY, openaiInstructions } from '../../src/features/voice/instructions.ts'

describe('Assisa’s OpenAI voice profile', () => {
  it('goes with every line, with the line’s feeling and names after it', () => {
    const said = openaiInstructions('warm and appreciative', 'Say "Oyerinde" as oh-YEH-rin-deh.')
    for (const line of ASSISA_VOICE_PROFILE) expect(said).toContain(line)
    expect(said).toContain('Feeling for this line (subtle): warm and appreciative.')
    expect(said.indexOf('Feeling for this line')).toBeGreaterThan(said.indexOf('Consistency'))
    expect(said).toContain('Pronunciation: Say "Oyerinde"')
  })
  it('asks for natural Nigerian English, never exaggerated, and every value said as written', () => {
    const said = openaiInstructions()
    expect(said).toMatch(/natural Nigerian English\. Never exaggerate it/)
    expect(said).toMatch(/never change, round or skip a value/)
    expect(said).not.toMatch(/Feeling for this line|Pronunciation:/)
  })
  it('in Pidgin: the Pidgin accent and how Pidgin sounds, in place of the English accent; English never hears it', () => {
    const pidgin = openaiInstructions('warm', '', 'pcm')
    expect(pidgin).toContain(PIDGIN_ACCENT)
    expect(pidgin).toContain(PIDGIN_DELIVERY)
    expect(pidgin).not.toMatch(/natural Nigerian English/)
    expect(pidgin.indexOf(PIDGIN_DELIVERY)).toBeLessThan(pidgin.indexOf('Delivery:'))
    expect(openaiInstructions('warm')).not.toContain('How Pidgin sounds')
    expect(openaiInstructions('warm')).toBe(openaiInstructions('warm', '', 'en'))
  })
  it('says listening sounds softly, contractions as one word, and details clearly; feeling follows the moment', () => {
    const said = openaiInstructions()
    expect(said).toMatch(/"Mm-hmm\.", "Hmm…".*soft, brief and relaxed/)
    expect(said).toMatch(/Contractions .* as one easy word/)
    expect(said).toMatch(/clear, steady and precise when confirming details or reading them back/)
    expect(said).toMatch(/gentler and a little slower when the customer has a problem or is upset, sincere and never dramatic/)
  })
  it('falls back to marin for a voice it doesn’t know', () => {
    expect(OPENAI_VOICES).toContain('gleam')
    expect(openaiVoice('cedar')).toBe('cedar')
    expect(openaiVoice('someone-else')).toBe(DEFAULT_OPENAI_VOICE)
    expect(DEFAULT_OPENAI_VOICE).toBe('marin')
  })
})
