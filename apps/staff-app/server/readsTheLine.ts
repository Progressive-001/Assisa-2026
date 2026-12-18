// Is the voice reading the line, or talking? The realtime model is made for conversation, so now and
// then it may ANSWER a line instead of reading it: sent "What is your first name?", it can say "My
// name is ChatGPT". Its own transcript of what it is saying arrives with the sound, so it is checked
// here, word by word, before that sound is passed on (realtimeSpeech.ts).

/** Words in the order they come, lower case, no accents; "I’ve" is one word. */
const wordsOf = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\p{M}'’]/gu, '')
    .match(/[a-z]+/g) ?? []

/** A line with figures or signs in it: they are said as words, in ways that can't be foreseen. */
const FIGURES = /[\d₦$£€%@/&+_]/

/** How figures, signs and dates are said: left out on both sides when the line has any. */
const SAID_FOR_FIGURES = new Set(
  (
    'zero oh one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen ' +
    'twenty thirty forty fifty sixty seventy eighty ninety hundred thousand million billion and point naira kobo dollar dollars cents pounds euros ' +
    'first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth thirteenth fourteenth fifteenth sixteenth seventeenth ' +
    'eighteenth nineteenth twentieth thirtieth st nd rd th of january february march april may june july august september october november december ' +
    'at dot slash dash hyphen underscore plus percent am pm oclock'
  ).split(' '),
)

/** What Assisa never says of herself, unless the line itself has it. */
const NEVER = /\b(chat\s?gpt|gpt|open\s?ai|language model|an ai|virtual assistant|ai assistant)\b/i

/** Letters enough to tell a reading from an answer (about three words). */
const ENOUGH = 12

/**
 * Lay `a` against `b`, letter by letter (how many letters differ). Letters and not words, so that
 * "B V N" is "BVN", and a name spelled a little differently is still that name.
 * `differ`: how far all of `a` is from the nearest beginning of `b`; `length`: how long that beginning is.
 */
function layAgainstStart(a: string, b: string): { differ: number; length: number } {
  let row = Uint16Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const next = new Uint16Array(b.length + 1)
    next[0] = i
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    row = next
  }
  let length = 0
  for (let j = 1; j <= b.length; j++) if (row[j] <= row[length]) length = j
  return { differ: row[length], length }
}

/**
 * 'reading': what was said so far is the line. 'talking': it is something else, the line with more
 * added after it, or (when `finished`: nothing more is coming) only part of the line.
 * 'unsure': too little was said to tell.
 */
export function readsTheLine(line: string, said: string, finished = false): 'reading' | 'talking' | 'unsure' {
  if (NEVER.test(said) && !NEVER.test(line)) return 'talking'
  if (finished && !/[\p{L}\p{N}]/u.test(said)) return 'unsure'
  const figures = FIGURES.test(line)
  const letters = (text: string) => wordsOf(text).filter((w) => !figures || !SAID_FOR_FIGURES.has(w)).join('')
  const want = letters(line)
  // The last word may still be arriving ("na", then "me").
  const heard = letters(finished ? said : said.replace(/[\p{L}\p{M}'’]+$/u, ''))
  // A line of figures only: nothing but figures may be said.
  if (!want) return heard.length > 1 ? 'talking' : finished ? 'reading' : 'unsure'
  if (!heard) return finished ? 'talking' : 'unsure'
  if (!finished && heard.length < Math.min(ENOUGH, want.length)) return 'unsure'

  // Is what she said the beginning of the line? Very short lines ("Mm-hmm.", "OK") are written many ways.
  const short = want.length <= 5
  const begun = layAgainstStart(heard, want)
  // Is the whole line the beginning of what she said, with more after it ("Are you married? No.")?
  const all = layAgainstStart(want, heard)
  const more = all.differ <= want.length * 0.25 ? heard.length - all.length : 0
  if (more > (short ? 2 : 1)) return 'talking'
  // All of the line was said: judged against the line, so words written out in full don't count as more.
  const differ = Math.min(begun.differ, all.differ)
  if (differ > heard.length * (short ? 0.5 : 0.35)) return 'talking'
  if (finished && want.length - begun.length > Math.max(3, want.length * 0.2)) return 'talking'
  return 'reading'
}
