// The free voice: the browser's own speech, used when the cloud voice can't speak (no credit, not
// set up, out of reach). It picks the voice that suits Assisa best and says long messages in pieces.
import { describe, expect, it } from 'vitest'
import { bestVoice, pieces, voiceScore } from '../../src/features/voice/tts/browserVoice'

// Voices as Edge on Windows lists them, with some of Chrome's.
const EDGE = [
  { name: 'Microsoft David - English (United States)', lang: 'en-US' },
  { name: 'Microsoft Zira - English (United States)', lang: 'en-US' },
  { name: 'Microsoft Aria Online (Natural) - English (United States)', lang: 'en-US' },
  { name: 'Microsoft Sonia Online (Natural) - English (United Kingdom)', lang: 'en-GB' },
  { name: 'Microsoft Abeo Online (Natural) - English (Nigeria)', lang: 'en-NG' },
  { name: 'Microsoft Ezinne Online (Natural) - English (Nigeria)', lang: 'en-NG' },
  { name: 'Microsoft Denise Online (Natural) - French (France)', lang: 'fr-FR' },
]

describe('choosing the free voice', () => {
  it('in Edge: Microsoft’s Nigerian voice, Ezinne (a woman’s voice, like Assisa’s)', () => {
    expect(bestVoice(EDGE)?.name).toMatch(/Ezinne/)
  })

  it('no Nigerian voice: a natural English voice over a robotic one, British over American', () => {
    const noNigerian = EDGE.filter((v) => v.lang !== 'en-NG')
    expect(bestVoice(noNigerian)?.name).toMatch(/Sonia/)
    expect(bestVoice(noNigerian.filter((v) => !/Natural/.test(v.name)))?.name).toMatch(/Zira/)
  })

  it('Chrome’s Google voices work too (written en_GB on some systems)', () => {
    expect(bestVoice([{ name: 'Google US English', lang: 'en-US' }, { name: 'Google UK English Female', lang: 'en_GB' }])?.name).toBe('Google UK English Female')
  })

  it('never a voice that doesn’t speak English', () => {
    expect(voiceScore({ name: 'Microsoft Denise Online (Natural) - French (France)', lang: 'fr-FR' })).toBeLessThan(0)
    expect(bestVoice([{ name: 'Denise', lang: 'fr-FR' }])).toBeUndefined()
  })
})

describe('saying a long message in pieces', () => {
  it('a short message is one piece', () => {
    expect(pieces('Hello, I’m Assisa. What is your name?')).toEqual(['Hello, I’m Assisa. What is your name?'])
  })

  it('a long one is split between sentences, never inside one', () => {
    const text = 'Thank you, Ada. I’ve written down that 20,000 naira left your account on Monday. The money did not reach your sister. Is that right? You can say yes, or tell me what to change.'
    const out = pieces(text, 90)
    expect(out.length).toBeGreaterThan(1)
    expect(out.join(' ')).toBe(text)
    out.forEach((p) => expect(p).toMatch(/[.!?]$/))
  })

  it('extra spaces and blank text are tidied away', () => {
    expect(pieces('  One.   Two!  ')).toEqual(['One. Two!'])
    expect(pieces('   ')).toEqual([])
  })
})
