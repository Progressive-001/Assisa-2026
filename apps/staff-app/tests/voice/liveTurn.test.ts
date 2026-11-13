// Whose turn it is, in words: with a microphone that can't be used (not allowed on the tablet, or
// none), the screen never says "just talk" or "listening"; it says to type.
import { describe, expect, it } from 'vitest'
import { EN } from '../../src/features/language/lines/en'
import { PCM } from '../../src/features/language/lines/pcm'
import { turnOf, turnWords, type TurnNow } from '../../src/features/voice/liveTurn'

const now = (over: Partial<TurnNow> = {}): TurnNow => ({ speaking: false, muted: false, micDown: false, resting: false, listening: false, hearing: false, thinking: false, canTalk: true, ...over })

describe('the turn line', () => {
  it('with a working microphone: as before', () => {
    expect(turnOf(now({ listening: true }))).toBe('listening')
    expect(turnWords(now({ listening: true }), EN)).toBe('Your turn: just talk')
    expect(turnOf(now({ listening: true, hearing: true }))).toBe('hearing')
    expect(turnOf(now({ speaking: true, listening: true }))).toBe('speaking')
    expect(turnOf(now({ thinking: true }))).toBe('thinking')
    expect(turnOf(now({ resting: true }))).toBe('resting')
    expect(turnWords(now(), EN)).toBe(EN.liveTapToTalk)
    expect(turnWords(now({ canTalk: false }), EN)).toBe(EN.liveWaiting)
  })

  it('with the microphone down, on the customer’s turn: "type your answer", never "just talk"', () => {
    const down = now({ micDown: true })
    expect(turnOf(down)).toBe('waiting')
    expect(turnWords(down, EN)).toBe('The microphone is off here. Please type your answer.')
    expect(turnWords(down, PCM)).toBe(PCM.liveMicOff)
    // Even while one more try is under way, or listening had paused: nobody is being heard.
    for (const t of [now({ micDown: true, listening: true }), now({ micDown: true, listening: true, hearing: true }), now({ micDown: true, resting: true })]) {
      expect(turnOf(t)).toBe('waiting')
      expect(turnWords(t, EN)).not.toMatch(/just talk|listening/i)
    }
  })

  it('with the microphone down, Assisa’s own turns read as usual', () => {
    expect(turnWords(now({ micDown: true, speaking: true }), EN)).toBe(EN.liveSpeaking)
    expect(turnWords(now({ micDown: true, thinking: true }), EN)).toBe(EN.liveThinking)
    expect(turnWords(now({ micDown: true, canTalk: false }), EN)).toBe(EN.liveWaiting)
  })

  it('muted by the customer is said as muted, whatever the microphone', () => {
    expect(turnOf(now({ muted: true, micDown: true }))).toBe('muted')
    expect(turnWords(now({ muted: true, micDown: true }), EN)).toBe(EN.liveMuted)
  })

  it('the new line never says “AI”, in English or Pidgin', () => {
    for (const T of [EN, PCM]) expect(T.liveMicOff).not.toMatch(/\bAI\b|artificial/i)
  })
})
