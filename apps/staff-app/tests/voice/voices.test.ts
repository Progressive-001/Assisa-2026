// The voices the app offers are the ones the server accepts (anything else would quietly become marin).
import { describe, expect, it } from 'vitest'
import { OPENAI_VOICES } from '../../server/voiceProfile.ts'
import { CANDIDATES } from '../../src/features/voice/audition'
import { VOICES } from '../../src/features/voice/tts/cloudTts'

describe('OpenAI voices', () => {
  it('are the same in the app and on the server, gleam included', () => {
    expect(VOICES.openai.map((v) => v.id)).toEqual([...OPENAI_VOICES])
    expect(VOICES.openai.map((v) => v.id)).toContain('gleam')
  })
  it('compares only voices the server accepts', () => {
    for (const v of CANDIDATES) expect(OPENAI_VOICES as readonly string[]).toContain(v)
  })
})
