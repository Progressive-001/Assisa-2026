// The pure parts of the listening measurement script (scripts/listening-measure.mjs): word error rate,
// reading a WAV, the transcripts file, the averages. No model runs here and nothing is read from disk.
import { describe, expect, it } from 'vitest'
import { averages, nameWords, namesHeard, normalise, parseArgs, parseWav, readEntry, toRate, wordErrorRate, wordErrors, words } from '../../scripts/listening-measure.mjs'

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
    expect(a.pcm).toMatchObject({ files: 1, wer: 0.6, seconds: 2 })
  })
})

describe('how a number is written is not a word that was not heard', () => {
  it('number words become digits', () => {
    expect(normalise('twenty thousand naira')).toBe('20000 naira')
    expect(normalise('two hundred and fifty')).toBe('250')
    expect(normalise('one hundred and five thousand')).toBe('105000')
    expect(normalise('twenty eight')).toBe('28')
    expect(normalise('fifteen')).toBe('15')
    expect(normalise('five million')).toBe('5000000')
  })

  it('a number read out digit by digit is one number', () => {
    expect(normalise('zero eight zero three four one two eight eight nine one')).toBe('08034128891')
    expect(normalise('oh eight oh three four one two eight eight nine one')).toBe('08034128891')
    // Fewer than three single digits are words, not a number read out.
    expect(normalise('one of them')).toBe('1 of them')
  })

  it('ordinals and written forms agree with the digits', () => {
    expect(normalise('the twenty eighth')).toBe('the 28')
    expect(normalise('the 28th')).toBe('the 28')
    expect(normalise('on the first of June')).toBe('on the 1 of june')
    expect(normalise('20,000 naira')).toBe('20000 naira')
    expect(normalise('1,250,000')).toBe('1250000')
  })

  it('a long number written in groups is one number; separate numbers are not joined', () => {
    expect(normalise('0803 412 8891')).toBe('08034128891')
    expect(normalise('0803-412-8891')).toBe('08034128891')
    expect(normalise('28 11 2026')).toBe('28 11 2026')
    expect(normalise('two hundred and fifty twenty twenty six')).toBe('250 20 26')
  })

  it('lower case, no punctuation, and no [BLANK_AUDIO]-style tags', () => {
    expect(normalise('[BLANK_AUDIO] Hello, World! (music)')).toBe('hello world')
    expect(normalise(' [ Silence ] ')).toBe('')
  })

  it('so the same thing said or written either way scores as perfect', () => {
    expect(wordErrorRate('I lost twenty thousand naira on the twenty eighth', 'I lost 20,000 naira on the 28th.')).toBe(0)
    expect(wordErrorRate('my number is zero eight zero three four one two eight eight nine one', 'My number is 08034128891')).toBe(0)
    expect(wordErrorRate('twenty thousand', 'twenty thousand [BLANK_AUDIO]')).toBe(0)
    // A real error is still one.
    expect(wordErrorRate('twenty thousand naira', '30,000 naira')).toBeCloseTo(1 / 2)
  })
})

describe('error counts and the pooled rate', () => {
  it('counts errors and words said', () => {
    expect(wordErrors('i want to open an account', 'i want to open account')).toEqual({ errors: 1, words: 6 })
    expect(wordErrors('', 'you')).toEqual({ errors: 1, words: 0 })
  })

  it('pools all the errors over all the words, per language, so a long answer counts for more than a short one', () => {
    const rows = [
      { language: 'en', wer: 1, errors: 1, words: 1, seconds: 2, names: 0, namesHeard: 0 },
      { language: 'en', wer: 0, errors: 0, words: 9, seconds: 4, names: 0, namesHeard: 0 },
      { language: 'pcm', wer: 0.5, errors: 5, words: 10, seconds: 6, names: 0, namesHeard: 0 },
    ]
    const a = averages(rows)
    // The plain mean of the two English files would be 0.5; pooled it is 1 error in 10 words.
    expect(a.en.pooledWer).toBeCloseTo(0.1)
    expect(a.en.wer).toBeCloseTo(0.5)
    expect(a.en.words).toBe(10)
    expect(a.pcm.pooledWer).toBeCloseTo(0.5)
  })
})

describe('the names line', () => {
  it('finds the capitalised names, not the word that only starts a sentence', () => {
    expect(nameWords('My name is Adaeze Okonkwo. Please call Tunde. Ngozi is here')).toEqual(['adaeze', 'okonkwo', 'tunde', 'ngozi'])
    expect(nameWords("I'm Musa Bello from Ikeja")).toEqual(['musa', 'bello', 'ikeja'])
    expect(nameWords('i lost my money')).toEqual([])
  })

  it('says whether each name was heard exactly', () => {
    expect(namesHeard('My name is Adaeze Okonkwo', 'my name is adaeze okonko')).toEqual({ names: 2, heard: 1, missed: ['okonkwo'] })
    expect(namesHeard('Musa Bello', 'Musa Bello.')).toEqual({ names: 2, heard: 2, missed: [] })
  })

  it('is added up per language beside the word error rate', () => {
    const a = averages([
      { language: 'en', wer: 0, errors: 0, words: 4, seconds: 1, names: 2, namesHeard: 1 },
      { language: 'en', wer: 0, errors: 0, words: 4, seconds: 1, names: 1, namesHeard: 1 },
    ])
    expect(a.en.names).toBe(3)
    expect(a.en.namesHeard).toBe(2)
  })
})

describe('the options', () => {
  it('take a folder, a device and a model', () => {
    expect(parseArgs(['clips'])).toEqual({ folder: 'clips', device: 'cpu', model: undefined })
    expect(parseArgs(['clips', '--device', 'webgpu', '--model', 'Xenova/whisper-small.en'])).toEqual({ folder: 'clips', device: 'webgpu', model: 'Xenova/whisper-small.en' })
    expect(parseArgs(['--model=Xenova/whisper-tiny.en', 'clips', '--device=cpu'])).toEqual({ folder: 'clips', device: 'cpu', model: 'Xenova/whisper-tiny.en' })
  })

  it('say plainly when something is wrong', () => {
    expect(() => parseArgs(['clips', '--device'])).toThrow('--device needs a value')
    expect(() => parseArgs(['clips', '--speed', 'fast'])).toThrow('Unknown option --speed')
    expect(() => parseArgs(['a', 'b'])).toThrow('Only one folder')
    expect(() => parseArgs(['clips', '--model', '../elsewhere'])).toThrow('folder name under public/models')
    expect(() => parseArgs(['clips', '--model', 'C:/models/x'])).toThrow('folder name under public/models')
    expect(() => parseArgs(['clips', '--model', 'https://example.com/x'])).toThrow('folder name under public/models')
  })
})
