// Bank Privacy Mode, speaking (src/features/voice/tts/speechPlan.ts): her fixed lines in her own voice;
// anything with the customer's details in it by a voice installed on the device, never sent out.
import { describe, expect, it } from 'vitest'
import { planSpeech } from '../../src/features/voice/tts/speechPlan'
import { bestVoice } from '../../src/features/voice/tts/browserVoice'
import { isApprovedLine } from '../../src/features/privacy/approvedLines'
import { speakable } from '../../src/features/voice/speakable'
import { linesFor } from '../../src/features/language/lines'

const EN = linesFor('en')
const PCM = linesFor('pcm')

/** Nothing of the customer's in what goes to the outside voice. */
const outsideOf = (text: string) =>
  planSpeech(speakable(text))
    .filter((p) => p.by === 'outside')
    .map((p) => p.text)
    .join(' ')

describe('who says which part of a message', () => {
  it('a message wholly of her own wording goes whole to her voice (so a recording of it is found)', () => {
    const line = 'That’s alright. We can continue without it. Do you have the transaction reference or session ID? It’s okay if you don’t.'
    expect(planSpeech(line)).toEqual([{ text: line, by: 'outside' }])
  })

  it('a name, an amount, a date, last digits, a reference or an email is said on the device', () => {
    const messages = [
      'Thank you, Emmanuel. What can I help you with today?',
      'Thank you. I’ve noted ₦50,000. When did it happen?',
      'Thank you. I’ve noted your phone number, ending in 5 0 0 4. What’s your account number?',
      'Just to be sure, was it on Wednesday, 25 November 2026?',
      'Thank you. I’ve noted FT2345678.',
      'Let me spell it back, so you can check: A, D, A, at gmail dot com. Is that right?',
    ]
    for (const m of messages) {
      const said = speakable(m)
      const parts = planSpeech(said)
      // Every word is said, in order, by one voice or the other.
      expect(parts.map((p) => p.text).join(' ')).toBe(said.replace(/\s+/g, ' ').trim())
      expect(parts.some((p) => p.by === 'device'), m).toBe(true)
      const out = outsideOf(m)
      for (const secret of ['Emmanuel', '50,000', '5 0 0 4', '25 November', 'FT2345678', 'gmail']) expect(out, m).not.toContain(secret)
      // What does go out is approved, so the server says it.
      for (const p of parts.filter((x) => x.by === 'outside')) expect(isApprovedLine(p.text), p.text).toBe(true)
    }
  })

  it('her question after the customer’s details keeps her own voice; a word or two beside them does not switch voices', () => {
    const parts = planSpeech(speakable('Thank you. I’ve noted your phone number, ending in 5 0 0 4. What’s your account number?'))
    expect(parts).toEqual([
      { text: 'Thank you. I’ve noted your phone number, ending in 5 0 0 4.', by: 'device' },
      { text: 'What’s your account number?', by: 'outside' },
    ])
  })

  it('the line asking staff to read the details is her own fixed line, in both languages', () => {
    expect(isApprovedLine(EN.staffReadsDetails)).toBe(true)
    expect(isApprovedLine(PCM.staffReadsDetails)).toBe(true)
  })
})

describe('the device voice for a customer’s details is one installed on the device', () => {
  const voices = [
    { name: 'Microsoft Ezinne Online (Natural) - English (Nigeria)', lang: 'en-NG', localService: false },
    { name: 'Google UK English Female', lang: 'en-GB', localService: false },
    { name: 'Microsoft Zira - English (United States)', lang: 'en-US', localService: true },
  ]
  it('never a network voice, however good it sounds', () => {
    expect(bestVoice(voices)?.name).toMatch(/Ezinne/)
    expect(bestVoice(voices, true)?.name).toMatch(/Zira/)
  })
  it('none installed: none at all (the staff are asked to read instead)', () => {
    expect(bestVoice(voices.slice(0, 2), true)).toBeUndefined()
  })
})
