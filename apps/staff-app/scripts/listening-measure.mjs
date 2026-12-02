// The pure parts of scripts/measure-listening.mjs: reading a WAV file, comparing what was heard with what
// was said (word error rate), and averaging. Kept apart so they can be tested. No model, no network.

/** Lower case, no punctuation (apostrophes stay inside words), one space between words. */
export function words(text) {
  return String(text ?? '')
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/[^a-z0-9'\s]/g, ' ')
    .replace(/(^|\s)'+|'+(?=\s|$)/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
}

/**
 * Word error rate: the fewest words that must be put in, taken out or swapped to turn what was heard into
 * what was said, divided by the number of words said. 0 is perfect; it can pass 1 when much extra is heard.
 * Nothing said and nothing heard is 0; nothing said but something heard is 1.
 */
export function wordErrorRate(expected, heard) {
  const ref = words(expected)
  const hyp = words(heard)
  if (!ref.length) return hyp.length ? 1 : 0
  let row = Array.from({ length: hyp.length + 1 }, (_, j) => j)
  for (let i = 1; i <= ref.length; i++) {
    const next = [i]
    for (let j = 1; j <= hyp.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (ref[i - 1] === hyp[j - 1] ? 0 : 1))
    }
    row = next
  }
  return row[hyp.length] / ref.length
}

/** What a transcripts.json entry says: a text on its own (English), or { text, language: 'en' | 'pcm' }. */
export function readEntry(name, entry) {
  const text = typeof entry === 'string' ? entry : entry?.text
  const language = typeof entry === 'string' ? 'en' : (entry?.language ?? 'en')
  if (typeof text !== 'string') throw new Error(`transcripts.json: "${name}" has no text.`)
  if (language !== 'en' && language !== 'pcm') throw new Error(`transcripts.json: "${name}" has language "${language}"; use "en" or "pcm".`)
  return { text, language }
}

/** Read a WAV file (16-bit, 24-bit or 32-bit whole numbers, or 32-bit decimals; any rate; any channels). */
export function parseWav(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const tag = (at) => String.fromCharCode(...bytes.subarray(at, at + 4))
  if (bytes.length < 12 || tag(0) !== 'RIFF' || tag(8) !== 'WAVE') throw new Error('not a WAV file')
  let format
  let data
  for (let at = 12; at + 8 <= bytes.length; ) {
    const size = view.getUint32(at + 4, true)
    const body = at + 8
    if (tag(at) === 'fmt ') {
      format = { code: view.getUint16(body, true), channels: view.getUint16(body + 2, true), rate: view.getUint32(body + 4, true), bits: view.getUint16(body + 14, true) }
      // WAVE_FORMAT_EXTENSIBLE: the real format is the first two bytes of its sub-format.
      if (format.code === 0xfffe && size >= 26) format.code = view.getUint16(body + 24, true)
    } else if (tag(at) === 'data') {
      data = { from: body, length: Math.min(size, bytes.length - body) }
    }
    at = body + size + (size % 2)
  }
  if (!format || !data) throw new Error('the WAV file has no sound in it')
  const { code, channels, rate, bits } = format
  if (!channels || !rate) throw new Error('the WAV file header is not valid')
  const sample = (o) => {
    if (code === 3 && bits === 32) return view.getFloat32(o, true)
    if (code === 1 && bits === 16) return view.getInt16(o, true) / 32768
    if (code === 1 && bits === 24) return (((view.getUint8(o + 2) << 24) | (view.getUint8(o + 1) << 16) | (view.getUint8(o) << 8)) >> 8) / 8388608
    if (code === 1 && bits === 32) return view.getInt32(o, true) / 2147483648
    throw new Error(`WAV format ${code} with ${bits} bits is not supported (use 16-bit)`)
  }
  const step = bits / 8
  const frames = Math.floor(data.length / (step * channels))
  const out = new Float32Array(frames)
  for (let i = 0; i < frames; i++) {
    let sum = 0
    for (let c = 0; c < channels; c++) sum += sample(data.from + (i * channels + c) * step)
    out[i] = sum / channels
  }
  return { samples: out, rate }
}

/** Bring a sound to the rate the model hears (16 kHz), by linear interpolation as the tablet does. */
export function toRate(samples, from, to = 16000) {
  if (from === to) return samples
  const length = Math.floor((samples.length * to) / from)
  const out = new Float32Array(length)
  const ratio = from / to
  for (let i = 0; i < length; i++) {
    const at = i * ratio
    const a = Math.floor(at)
    const b = Math.min(a + 1, samples.length - 1)
    out[i] = samples[a] + (samples[b] - samples[a]) * (at - a)
  }
  return out
}

/** Average the rows of each language: files, mean word error rate, mean seconds. */
export function averages(rows) {
  const by = {}
  for (const row of rows) (by[row.language] ??= []).push(row)
  const mean = (list, key) => list.reduce((sum, r) => sum + r[key], 0) / list.length
  return Object.fromEntries(Object.entries(by).map(([language, list]) => [language, { files: list.length, wer: mean(list, 'wer'), seconds: mean(list, 'seconds') }]))
}
