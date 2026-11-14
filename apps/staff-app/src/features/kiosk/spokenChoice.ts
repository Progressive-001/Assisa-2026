// Saying a choice instead of tapping it, on the kiosk's screens: "complaint", "the first one", "open
// an account", "Bello", "anyone", in English or Pidgin. Only the screen's own choices are matched;
// nothing that was said is kept.

/** One choice on the screen: its words as shown, and other words people use for it. */
export type Spoken = { label: string; words?: string[] }

/** Words that don't tell one choice from another ("I want to fill the form, please"). */
const FILLER = new Set([
  'i', "i'm", 'im', 'me', 'my', 'we', 'you', 'your', 'it', 'is', 'am', 'are', 'be', 'a', 'an', 'the', 'this', 'that', 'to', 'for', 'of', 'in', 'on', 'and', 'with', 'about',
  'want', 'wanna', 'would', 'like', 'need', 'come', 'came', 'do', 'fill', 'form', 'one', 'please', 'just', 'yes', 'ok', 'okay', 'so', 'um', 'uh', 'er', 'oh', 'ah',
  // Nigerian Pidgin
  'wan', 'make', 'na', 'dey', 'go', 'abeg', 'e', 'wey', 'sha', 'sef', 'don',
])

/** "The first one", "number two", "the last one". */
const ORDINALS: [RegExp, number][] = [
  [/\b(first|1st)\b/, 0],
  [/\b(second|2nd)\b/, 1],
  [/\b(third|3rd)\b/, 2],
  [/\b(fourth|4th)\b/, 3],
  [/\b(fifth|5th)\b/, 4],
]
const NUMBERS = ['one', 'two', 'three', 'four', 'five']

const clean = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[’‘]/g, "'")
    .replace(/[^\p{L}\d' ]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()

const wordsOf = (text: string) => clean(text).split(' ').filter((w) => w.length >= 3 && !FILLER.has(w))

/** Two words are the same word said differently: "complain" and "complaint", "open" and "opening". */
const alike = (a: string, b: string) => a === b || (Math.min(a.length, b.length) >= 4 && (a.startsWith(b) || b.startsWith(a)))

/** Which choice was said (its place on the screen), or nothing if it isn't clear. */
export function pickSpoken(said: string, choices: Spoken[]): number | undefined {
  const t = clean(said)
  if (!t || !choices.length) return undefined
  // By its place: "the first one", "the last one", "number two", or just "two".
  if (/\blast\b/.test(t)) return choices.length - 1
  for (const [pattern, at] of ORDINALS) if (pattern.test(t)) return at < choices.length ? at : undefined
  const bare = t.replace(/^(number|no|na)\s+/, '').replace(/\s+(one|please)$/, '')
  const n = NUMBERS.indexOf(bare) >= 0 ? NUMBERS.indexOf(bare) : /^\d$/.test(bare) ? Number(bare) - 1 : -1
  if (n >= 0) return n < choices.length ? n : undefined
  // By its words: the one choice that shares the most words with what was said.
  const heard = wordsOf(t)
  const scores = choices.map((c) => {
    const own = [...wordsOf(c.label), ...(c.words ?? []).flatMap(wordsOf)]
    return heard.filter((w) => own.some((o) => alike(w, o))).length
  })
  const best = Math.max(...scores)
  if (best === 0) return undefined
  // Two choices equally named is not an answer.
  return scores.filter((s) => s === best).length === 1 ? scores.indexOf(best) : undefined
}

/** Other words for the bank's complaint form. */
export const COMPLAINT_WORDS = ['complain', 'complaint', 'problem', 'issue', 'wrong', 'money', 'transaction', 'transfer', 'failed', 'wahala']
/** Other words for "Anyone available". */
export const ANYONE_WORDS = ['anyone', 'anybody', 'any', 'whoever', 'someone', 'somebody', 'available', 'free', 'next']
