// The pure parts of the listening measurement script (scripts/listening-measure.mjs): word error rate,
// reading a WAV, the transcripts file, the averages. No model runs here and nothing is read from disk.
import { describe, expect, it } from 'vitest'
import { averages, parseWav, readEntry, toRate, wordErrorRate, words } from '../../scripts/listening-measure.mjs'

describe('word error rate', () => {
  it('is 0 for the same words, whatever the case and punctuation', () => {
    expect(wordErrorRate('Seven June, 1990.', 'seven june 1990')).toBe(0)
  })

  it('counts a swapped, a missed and an extra word, each as one error', () => {
    expect(wordErrorRate('i want to open an account', 'i want to open a account')).toBeCloseTo(1 / 6)
    expect(wordErrorRate('i want to open an account', 'i want to open account')).toBeCloseTo(1 / 6)
    expect(wordErrorRate('i want to open an account', 'i really want to open an account')).toBeCloseTo(1 / 6)
  })

  it('is 1 when nothing was heard, and can pass 1 when much extra was heard', () => {
    expect(wordErrorRate('seven june', '')).toBe(1)
    expect(wordErrorRate('seven june', 'a b c d e')).toBeGreaterThan(1)
  })

  it('nothing said and nothing heard is 0; nothing said but something heard is 1', () => {
    expect(wordErrorRate('', '')).toBe(0)
    expect(wordErrorRate('', 'you')).toBe(1)
  })

  it('keeps apostrophes inside a word and drops them around one', () => {
    expect(words("I don't know 'em' ")).toEqual(['i', "don't", 'know', 'em'])
    expect(words('it’s fine')).toEqual(["it's", 'fine'])
  })

  it('is computed on whole words: a near miss is a whole error', () => {
    expect(wordErrorRate('transfer', 'transfers')).toBe(1)
  })
})

/** A small WAV file, made here. */
function wav(samples: number[], { rate = 16000, channels = 1, bits = 16 }: { rate?: number; channels?: number; bits?: 16 | 32 } = {}) {
  const step = bits / 8
  const body = new DataView(new ArrayBuffer(samples.length * step))
  samples.forEach((s, i) => (bits === 16 ? body.setInt16(i * step, Math.round(s * 32767), true) : body.setFloat32(i * step, s, true)))
  const out = new Uint8Array(44 + body.byteLength)
  const view = new DataView(out.buffer)
  out.set(new TextEncoder().encode('RIFF'), 0)
  view.setUint32(4, 36 + body.byteLength, true)
  out.set(new TextEncoder().encode('WAVEfmt '), 8)
  view.setUint32(16, 16, true)
  view.setUint16(20, bits === 16 ? 1 : 3, true)
  view.setUint16(22, channels, true)
  view.setUint32(24, rate, true)
  view.setUint32(28, rate * channels * step, true)
  view.setUint16(32, channels * step, true)
  view.setUint16(34, bits, true)
  out.set(new TextEncoder().encode('data'), 36)
  view.setUint32(40, body.byteLength, true)
  out.set(new Uint8Array(body.buffer), 44)
  return out
}

describe('reading a sound', () => {
  it('reads a 16-bit mono WAV', () => {
    const { samples, rate } = parseWav(wav([0, 0.5, -0.5, 1]))
    expect(rate).toBe(16000)
    expect(Array.from(samples).map((s) => Number(s.toFixed(3)))).toEqual([0, 0.5, -0.5, 1])
  })

  it('mixes two channels down to one', () => {
    const { samples } = parseWav(wav([0.5, -0.5, 1, 0], { channels: 2 }))
    expect(Array.from(samples).map((s) => Number(s.toFixed(2)))).toEqual([0, 0.5])
  })

  it('reads 32-bit decimals', () => {
    expect(Array.from(parseWav(wav([0.25, -0.25], { bits: 32 })).samples)).toEqual([0.25, -0.25])
  })

  it('says plainly when it is not a WAV file', () => {
    expect(() => parseWav(new TextEncoder().encode('this is not a sound file at all'))).toThrow('not a WAV file')
  })

  it('brings another rate to 16 kHz', () => {
    expect(toRate(new Float32Array(48000), 48000).length).toBe(16000)
    const same = new Float32Array(10)
    expect(toRate(same, 16000)).toBe(same)
  })
})

describe('the transcripts file and the averages', () => {
  it('reads a plain text as English, and a language when it is given', () => {
    expect(readEntry('a.wav', 'hello')).toEqual({ text: 'hello', language: 'en' })
    expect(readEntry('b.wav', { text: 'i no get money', language: 'pcm' })).toEqual({ text: 'i no get money', language: 'pcm' })
    expect(readEntry('c.wav', { text: 'hello' })).toEqual({ text: 'hello', language: 'en' })
  })

  it('refuses an entry with no text or a language it does not know', () => {
    expect(() => readEntry('a.wav', {})).toThrow('has no text')
    expect(() => readEntry('a.wav', { text: 'x', language: 'yo' })).toThrow('use "en" or "pcm"')
  })

  it('averages each language on its own', () => {
    const rows = [
      { language: 'en', wer: 0.1, seconds: 1 },
      { language: 'en', wer: 0.3, seconds: 3 },
      { language: 'pcm', wer: 0.6, seconds: 2 },
    ]
    const a = averages(rows)
    expect(a.en.files).toBe(2)
    expect(a.en.wer).toBeCloseTo(0.2)
    expect(a.en.seconds).toBeCloseTo(2)
    expect(a.pcm).toEqual({ files: 1, wer: 0.6, seconds: 2 })
  })
})
