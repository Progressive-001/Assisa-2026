// The pure parts of scripts/measure-listening.mjs: reading a WAV file, comparing what was heard with what
// was said (word error rate, and the names), the options, and averaging. Kept apart so they can be tested. No model, no network.

const UNITS = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 }
const TENS = { twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 }
const SCALES = { thousand: 1000, million: 1000000 }
/** "first" to "ninth", "twelfth", "twentieth": the number each one is, and the cardinal word it comes from. */
const ORDINALS = { first: 'one', second: 'two', third: 'three', fourth: 'four', fifth: 'five', sixth: 'six', seventh: 'seven', eighth: 'eight', ninth: 'nine', tenth: 'ten', eleventh: 'eleven', twelfth: 'twelve', thirteenth: 'thirteen', fourteenth: 'fourteen', fifteenth: 'fifteen', sixteenth: 'sixteen', seventeenth: 'seventeen', eighteenth: 'eighteen', nineteenth: 'nineteen', twentieth: 'twenty', thirtieth: 'thirty' }
const DIGIT_WORDS = { zero: '0', oh: '0', one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9' }
const isNumberWord = (w) => w in UNITS || w in TENS || w === 'hundred' || w in SCALES
/** A run of at least this many single digits said one by one is a number read out ("zero eight zero three ..."). */
const DIGIT_RUN = 3

/** The number a run of number words says ("two hundred and fifty" is 250, "twenty eight" is 28), or null. A
 *  run that is not one number ("twenty twenty six") is read as several, each in its own right. */
function numbersFrom(run) {
  const out = []
  let total = 0
  let current = 0
  let open = false
  let last = ''
  const flush = () => {
    if (open) out.push(String(total + current))
    total = 0
    current = 0
    open = false
    last = ''
  }
  for (const w of run) {
    if (w in UNITS) {
      const v = UNITS[w]
      // A unit may follow tens ("twenty eight"), "hundred" or "and"; anything else starts a new number.
      if (open && last !== 'tens' && last !== 'hundred' && last !== 'scale') flush()
      if (open && last === 'tens' && v >= 10) flush()
      current += v
      last = v >= 10 ? 'teen' : 'unit'
    } else if (w in TENS) {
      if (open && last !== 'hundred' && last !== 'scale') flush()
      current += TENS[w]
      last = 'tens'
    } else if (w === 'hundred') {
      if (!open || (last !== 'unit' && last !== 'teen' && last !== 'tens')) flush()
      current = (current || 1) * 100
      last = 'hundred'
    } else if (w in SCALES) {
      if (!open) {
        current = 1
      }
      total += (current || 1) * SCALES[w]
      current = 0
      last = 'scale'
    }
    open = true
  }
  flush()
  return out
}

/** Number words to digits: "twenty thousand" is 20000, "zero eight zero three one two" is 080312, "twenty eighth"
 *  is 28. Whatever is not a number word is left alone. */
function numberWordsToDigits(tokens) {
  const out = []
  let i = 0
  while (i < tokens.length) {
    // The longest run of number words starting here (an "and" inside a run, between number words, is part of it).
    let j = i
    while (j < tokens.length) {
      const w = tokens[j] in ORDINALS ? ORDINALS[tokens[j]] : tokens[j]
      if (isNumberWord(w) || (tokens[j] === 'oh' && (j > i || (j + 1 < tokens.length && isNumberWord(tokens[j + 1]))))) {
        j++
      } else if (tokens[j] === 'and' && j > i && j + 1 < tokens.length && isNumberWord(tokens[j + 1] in ORDINALS ? ORDINALS[tokens[j + 1]] : tokens[j + 1]) && /hundred|thousand|million/.test(tokens[j - 1])) {
        j++
      } else {
        break
      }
      // An ordinal ends its number ("twenty eighth").
      if (tokens[j - 1] in ORDINALS) break
    }
    if (j === i) {
      out.push(tokens[i])
      i++
      continue
    }
    const run = tokens.slice(i, j)
    const ordinal = run[run.length - 1] in ORDINALS
    const words = run.map((w) => (w in ORDINALS ? ORDINALS[w] : w)).filter((w) => w !== 'and')
    if (!ordinal && words.length >= DIGIT_RUN && words.every((w) => w in DIGIT_WORDS) && words.some((w) => w !== 'oh')) {
      out.push(words.map((w) => DIGIT_WORDS[w]).join(''))
    } else if (words.includes('oh')) {
      // Too short to be a number read out: "oh" is a word, not a zero, and the rest are numbers on their own.
      out.push(...words.flatMap((w) => (w === 'oh' ? ['oh'] : numbersFrom([w]))))
    } else {
      out.push(...numbersFrom(words))
    }
    i = j
  }
  return out
}

/**
 * What is compared, so that how a number is WRITTEN is never counted as a word that was not heard. Lower
 * case; "[BLANK_AUDIO]" and "(music)" tags removed; "20,000" is 20000 and "28th" is 28; number words become
 * digits ("twenty thousand" is 20000, "zero eight zero three ..." is 0803..., "twenty eighth" is 28); a long
 * number written in groups ("0803 412 8891") is one number; no punctuation (an apostrophe inside a word stays).
 */
export function normalise(text) {
  const plain = String(text ?? '')
    .toLowerCase()
    .replace(/\[[^\]]*\]|\([^)]*\)/g, ' ')
    .replace(/[‘’]/g, "'")
    .replace(/(\d),(?=\d{3}(?!\d))/g, '$1')
    .replace(/(\d)(?:st|nd|rd|th)(?![a-z])/g, '$1')
    .replace(/[^a-z0-9'\s]/g, ' ')
    .replace(/(^|\s)'+|'+(?=\s|$)/g, ' ')
  const tokens = numberWordsToDigits(plain.split(/\s+/).filter(Boolean))
  // Digits written in groups: one number when together they are as long as a phone or account number.
  const merged = []
  for (let i = 0; i < tokens.length; ) {
    if (!/^\d+$/.test(tokens[i])) {
      merged.push(tokens[i++])
      continue
    }
    let j = i
    let digits = ''
    while (j < tokens.length && /^\d+$/.test(tokens[j])) digits += tokens[j++]
    if (j - i > 1 && digits.length >= 10 && tokens.slice(i, j).every((t) => t.length <= 4)) merged.push(digits)
    else merged.push(...tokens.slice(i, j))
    i = j
  }
  return merged.join(' ')
}

/** The words that are compared: `normalise`, one by one. */
export function words(text) {
  return normalise(text).split(' ').filter(Boolean)
}

/**
 * The fewest words that must be put in, taken out or swapped to turn what was heard into what was said
 * ('errors'), and how many words were said ('words'). Both sides are normalised first.
 */
export function wordErrors(expected, heard) {
  const ref = words(expected)
  const hyp = words(heard)
  if (!ref.length) return { errors: hyp.length ? 1 : 0, words: 0 }
  let row = Array.from({ length: hyp.length + 1 }, (_, j) => j)
  for (let i = 1; i <= ref.length; i++) {
    const next = [i]
    for (let j = 1; j <= hyp.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (ref[i - 1] === hyp[j - 1] ? 0 : 1))
    }
    row = next
  }
  return { errors: row[hyp.length], words: ref.length }
}

/**
 * Word error rate: 'wordErrors' divided by the number of words said. 0 is perfect; it can pass 1 when much
 * extra is heard. Nothing said and nothing heard is 0; nothing said but something heard is 1.
 */
export function wordErrorRate(expected, heard) {
  const { errors, words: said } = wordErrors(expected, heard)
  return said ? errors / said : errors
}

/** Capitalised words that start a sentence without being a name. */
const NOT_NAMES = new Set(['i', 'my', 'the', 'a', 'an', 'it', 'its', 'he', 'she', 'we', 'they', 'you', 'your', 'this', 'that', 'there', 'please', 'yes', 'no', 'hello', 'hi', 'good', 'thank', 'thanks', 'ok', 'okay', 'and', 'but', 'so', 'can', 'could', 'is', 'was', 'what', 'when', 'where', 'how', 'why', 'today', 'yesterday', 'on', 'at', 'in', 'for', 'to', 'from', 'name', 'account', 'phone', 'email', 'date', 'transfer', 'then', 'also', 'if', 'as', 'of', 'with', 'by', 'about', 'after', 'before'])

/**
 * The names in what was said: its capitalised words, except "I" and a capitalised word that only starts a
 * sentence and is an everyday word ("My", "Please"). Lower case, without what follows an apostrophe.
 */
export function nameWords(expected) {
  const out = []
  const text = String(expected ?? '').replace(/[‘’]/g, "'")
  const pattern = /(^|[.!?]\s+|\s)([A-Z][A-Za-z']*)/g
  for (let m = pattern.exec(text); m; m = pattern.exec(text)) {
    const word = m[2].replace(/'.*$/, '').toLowerCase()
    const startsSentence = m[1] !== ' ' && !/^\s$/.test(m[1])
    if (!word || word === 'i') continue
    if (startsSentence && NOT_NAMES.has(word)) continue
    out.push(word)
  }
  return out
}

/** How many of the names said were heard exactly (as a whole word, whatever the case). */
export function namesHeard(expected, heard) {
  const names = nameWords(expected)
  const said = new Set(words(heard))
  const missed = names.filter((n) => !said.has(n))
  return { names: names.length, heard: names.length - missed.length, missed }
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

/**
 * Per language: how many files, the word error rate pooled over all of them (all the errors over all the words
 * said, so a long answer counts for more than a short one), the mean of each file's rate, the mean seconds,
 * and the names (said, and heard exactly).
 */
export function averages(rows) {
  const by = {}
  for (const row of rows) (by[row.language] ??= []).push(row)
  const mean = (list, key) => list.reduce((sum, r) => sum + r[key], 0) / list.length
  const total = (list, key) => list.reduce((sum, r) => sum + (r[key] ?? 0), 0)
  return Object.fromEntries(
    Object.entries(by).map(([language, list]) => {
      const said = total(list, 'words')
      return [
        language,
        {
          files: list.length,
          wer: mean(list, 'wer'),
          pooledWer: said ? total(list, 'errors') / said : mean(list, 'wer'),
          words: said,
          seconds: mean(list, 'seconds'),
          names: total(list, 'names'),
          namesHeard: total(list, 'namesHeard'),
        },
      ]
    })
  )
}

/** The measuring script's options: the folder, --device cpu|webgpu|... (default cpu) and --model <folder under
 *  public/models> (default: the pinned model). Throws a plain sentence for anything else. */
export function parseArgs(argv) {
  const out = { folder: undefined, device: 'cpu', model: undefined }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    const value = (name) => {
      const inline = arg.startsWith(name + '=') ? arg.slice(name.length + 1) : undefined
      const next = inline ?? argv[++i]
      if (!next || next.startsWith('--')) throw new Error(name + ' needs a value.')
      return next
    }
    if (arg === '--device' || arg.startsWith('--device=')) out.device = value('--device')
    else if (arg === '--model' || arg.startsWith('--model=')) out.model = value('--model')
    else if (arg.startsWith('--')) throw new Error('Unknown option ' + arg + '. The options are --device and --model.')
    else if (out.folder === undefined) out.folder = arg
    else throw new Error('Only one folder may be given (' + arg + ' is a second).')
  }
  // A model is a folder under public/models: never a path out of it, a drive or an address.
  if (out.model !== undefined && (/(^|[\\/])\.\.([\\/]|$)/.test(out.model) || /^[\\/]|^[A-Za-z]:|:\/\//.test(out.model))) {
    throw new Error('--model is a folder name under public/models (for example Xenova/whisper-base.en).')
  }
  if (!/^[a-z0-9_-]+$/i.test(out.device)) throw new Error('--device is a name such as cpu or webgpu.')
  return out
}
