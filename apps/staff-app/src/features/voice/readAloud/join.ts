// "Read it to me": a customer's detail as a run of her recorded pieces (pieces.ts), with short,
// natural gaps between them. Pure: no sound, no network, nothing kept. The tablet plays the run from
// memory (clips.ts), so the detail itself is never sent anywhere to be said.
//
// What is read is what the screen shows, by the same masking (assistant/answers.ts: present):
//   · phone, account number, transaction reference: the last four only ("ends in five, double zero, four");
//   · BVN, NIN: the last four; all eleven only when `whole` is asked for (a customer on a headset);
//   · amount: in full, in words ("two hundred and fifty thousand, five hundred naira");
//   · date: the day, the date and the month ("Wednesday, the twenty-fifth of November"), and the year
//     only when it isn't this year;
//   · name: spelled, letter by letter ("O, Y, E, R, I, N, D, E"), a pause between names;
//   · email: only the part the screen shows, spelled ("starts with E, double M, A … and ends at
//     gmail dot com"); the hidden letters are never said;
//   · home address: never read (the screen shows only the area, and a house and street can't be put
//     together from pieces); she says to ask a member of staff.
// A detail with something she has no piece for (a letter outside A to Z, an amount of a trillion) is
// `unsayable`: the whole reading then gives way to her line asking a member of staff (clips.ts).
// The pieces are the same in English and Pidgin, in her delivery for each: only their words differ.

import { piecesOf, type PieceKey, type PieceLanguage } from './pieces.ts'

/** One piece, and the silence before it, in seconds. */
export type Step = { piece: PieceKey; gap: number }
export type Reading = { steps: Step[]; unsayable: string[] }

export type DetailKind = 'bvn' | 'nin' | 'phone' | 'account' | 'reference' | 'amount' | 'date' | 'name' | 'email' | 'address'
/** `value`: as stored (an amount "18500.50", a date "2026-11-25"). `shown`: as the screen shows it
 *  (an email "emmanuel.t••••@gmail.com"); only the email uses it.
 *  `whole`: every digit of a BVN or NIN, not its last four; only they use it. */
export type Detail = { kind: DetailKind; value: string; shown?: string; whole?: boolean }

/** The gaps, in seconds: within a number ("two hundred"), after a thousand or a million (a comma),
 *  between digits or letters read one by one, between the groups of a whole BVN or NIN, between names, after the words before a detail, and
 *  between two details. */
export const GAP = { word: 0.03, comma: 0.16, digit: 0.24, group: 0.5, letter: 0.22, name: 0.55, lead: 0.2, detail: 0.65 } as const

const run = (pieces: PieceKey[], gap: number): Step[] => pieces.map((piece) => ({ piece, gap }))

// ── Numbers ──────────────────────────────────────────────────────────

const under20 = (n: number) => `n${n}` as PieceKey

function under100(n: number): Step[] {
  if (n < 20) return run([under20(n)], GAP.word)
  const tens = `n${Math.floor(n / 10) * 10}` as PieceKey
  return run(n % 10 ? [tens, under20(n % 10)] : [tens], GAP.word)
}

function under1000(n: number): Step[] {
  const hundreds = Math.floor(n / 100)
  const rest = n % 100
  const out: Step[] = hundreds ? run([under20(hundreds), 'hundred'], GAP.word) : []
  if (rest) out.push(...(hundreds ? run(['and'], GAP.word) : []), ...under100(rest))
  return out
}

const SCALES: [number, PieceKey][] = [
  [1e9, 'billion'],
  [1e6, 'million'],
  [1e3, 'thousand'],
]

/** A whole number in words, the British way Nigerian banks read amounts: 250,500 → "two hundred and
 *  fifty thousand, five hundred"; 1,005 → "one thousand and five". Up to 999,999,999,999. */
export function numberSteps(n: number): Step[] | null {
  if (!Number.isInteger(n) || n < 0 || n >= 1e12) return null
  if (n === 0) return run(['n0'], GAP.word)
  const out: Step[] = []
  let left = n
  for (const [size, scale] of SCALES) {
    const count = Math.floor(left / size)
    if (!count) continue
    const part = under1000(count)
    // A comma's pause before the next part ("two million, five hundred thousand").
    if (out.length) part[0] = { ...part[0], gap: GAP.comma }
    out.push(...part, { piece: scale, gap: GAP.word })
    left %= size
  }
  if (left) {
    const tail = under1000(left)
    if (out.length && left < 100) out.push({ piece: 'and', gap: GAP.word }, ...tail)
    else if (out.length) out.push({ ...tail[0], gap: GAP.comma }, ...tail.slice(1))
    else out.push(...tail)
  }
  return out
}

// ── Letters and digits, one by one ───────────────────────────────────

const LETTERS = /^[A-Z]$/
const MARKS: Record<string, PieceKey> = { '-': 'hyphen', '‐': 'hyphen', '–': 'hyphen', "'": 'apostrophe', '’': 'apostrophe', '‘': 'apostrophe', '`': 'apostrophe', '.': 'dot', _: 'underscore', '+': 'plus' }
const MARK_PIECES = new Set<PieceKey>(Object.values(MARKS))

/** A character's piece: a letter (its accents taken off: "Ọ" → O, "é" → E), a digit, or a mark. */
function pieceFor(ch: string): PieceKey | undefined {
  if (/^\d$/.test(ch)) return `n${ch}` as PieceKey
  if (MARKS[ch]) return MARKS[ch]
  const base = ch.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase()
  return LETTERS.test(base) ? (base as PieceKey) : undefined
}

/** Characters read one by one; two or three the same running are "double" or "triple" ("double
 *  zero", "double M"), as people in Nigeria read them out. */
function oneByOne(written: string[], gap: number, unsayable: string[]): Step[] {
  // Accents and tone marks off first ("Ẹ̀" is a letter and two marks): the letter is what is spelled.
  const chars = [...written.join('').normalize('NFD').replace(/\p{M}/gu, '')]
  const out: Step[] = []
  for (let i = 0; i < chars.length; ) {
    const piece = pieceFor(chars[i])
    if (!piece) {
      unsayable.push(chars[i])
      i++
      continue
    }
    // Only letters and digits are doubled ("double dot" is not something anyone says). Four the
    // same are two doubles ("double zero, double zero"), not "triple zero, zero".
    let length = 1
    if (!MARK_PIECES.has(piece)) while (i + length < chars.length && pieceFor(chars[i + length]) === piece) length++
    const same = length === 4 ? 2 : Math.min(length, 3)
    const lead = out.length ? gap : 0
    if (same === 1) out.push({ piece, gap: lead })
    else out.push({ piece: same === 2 ? 'double' : 'triple', gap: lead }, { piece, gap: GAP.word })
    i += same
  }
  return out
}

/** The last four letters and digits of a number or a reference, as the screen shows them. */
const lastFour = (value: string, digitsOnly: boolean) => [...(digitsOnly ? value.replace(/\D/g, '') : value.replace(/[^\p{L}\d]/gu, '').toUpperCase())].slice(-4)

// ── Each kind of detail ──────────────────────────────────────────────

/** A run that starts with the words before it ("The amount is"). */
const led = (lead: PieceKey, body: Step[]): Step[] => [{ piece: lead, gap: 0 }, ...(body.length ? [{ ...body[0], gap: GAP.lead }, ...body.slice(1)] : [])]

/** A BVN or NIN: its last four, or all of it in three short groups (4, 3, 4), so it can be followed.
 *  Anything that isn't eleven digits is not read. */
function govIdSteps(value: string, whole: boolean, unsayable: string[]): Step[] {
  const digits = value.replace(/\D/g, '')
  if (digits.length !== 11) {
    unsayable.push(value)
    return []
  }
  if (!whole) return oneByOne(lastFour(digits, true), GAP.digit, unsayable)
  return [digits.slice(0, 4), digits.slice(4, 7), digits.slice(7)].flatMap((group, i) => {
    const said = oneByOne([group], GAP.digit, unsayable)
    return i ? [{ ...said[0], gap: GAP.group }, ...said.slice(1)] : said
  })
}

function amountSteps(value: string, unsayable: string[]): Step[] {
  const total = Math.round(Number(value.replace(/[₦,\s]/g, '')) * 100)
  const naira = Math.floor(total / 100)
  const kobo = total % 100
  const nairaWords = Number.isFinite(total) && total >= 0 ? numberSteps(naira) : null
  const koboWords = kobo ? numberSteps(kobo) : []
  if (!nairaWords || !koboWords || !value.trim()) {
    unsayable.push(value)
    return []
  }
  // "eighteen thousand, five hundred naira, and fifty kobo"; "fifty kobo" alone when under a naira.
  if (!naira && kobo) return [...koboWords, { piece: 'kobo', gap: GAP.word }]
  const out = [...nairaWords, { piece: 'naira' as PieceKey, gap: GAP.word }]
  if (kobo) out.push({ piece: 'and', gap: GAP.comma }, ...koboWords, { piece: 'kobo', gap: GAP.word })
  return out
}

function dateSteps(value: string, today: Date, unsayable: string[]): Step[] {
  const m = value.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  const date = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : undefined
  if (!m || !date || date.getMonth() !== Number(m[2]) - 1 || date.getDate() !== Number(m[3])) {
    unsayable.push(value)
    return []
  }
  const out: Step[] = [
    { piece: `day${date.getDay()}` as PieceKey, gap: 0 },
    { piece: `d${date.getDate()}` as PieceKey, gap: GAP.comma },
    { piece: `m${date.getMonth() + 1}` as PieceKey, gap: GAP.word },
  ]
  // Another year than this one: "… of December, two thousand and twenty-five".
  if (date.getFullYear() !== today.getFullYear()) {
    const year = numberSteps(date.getFullYear())!
    out.push({ ...year[0], gap: GAP.comma }, ...year.slice(1))
  }
  return out
}

function nameSteps(value: string, unsayable: string[]): Step[] {
  const out: Step[] = []
  for (const word of value.trim().split(/\s+/).filter(Boolean)) {
    const letters = oneByOne([...word], GAP.letter, unsayable)
    if (!letters.length) continue
    out.push({ ...letters[0], gap: out.length ? GAP.name : 0 }, ...letters.slice(1))
  }
  if (!out.length) unsayable.push(value)
  return out
}

const DOMAIN_WORDS = new Set<string>(['gmail', 'yahoo', 'outlook', 'hotmail', 'icloud', 'com'])

/** The email as the screen shows it: its first letters, then the part after the @. */
function emailSteps(shown: string, unsayable: string[]): Step[] {
  const [local = '', domain] = shown.split('@')
  const start = local.split('•')[0]
  if (!domain || !start) {
    unsayable.push(shown)
    return []
  }
  const parts: Step[] = []
  domain
    .toLowerCase()
    .split('.')
    .forEach((part, i) => {
      if (i) parts.push({ piece: 'dot', gap: GAP.word })
      if (DOMAIN_WORDS.has(part)) parts.push({ piece: part as PieceKey, gap: GAP.word })
      else {
        const spelled = oneByOne([...part], GAP.letter, unsayable)
        if (spelled.length) parts.push({ ...spelled[0], gap: GAP.word }, ...spelled.slice(1))
      }
    })
  const begins = oneByOne([...start], GAP.letter, unsayable)
  return [...begins, { piece: 'emailEnds', gap: GAP.lead }, { piece: 'at', gap: GAP.word }, ...parts]
}

/** One detail, read the way the screen shows it. */
export function detailReading({ kind, value, shown, whole = false }: Detail, today = new Date()): Reading {
  const unsayable: string[] = []
  let steps: Step[]
  switch (kind) {
    case 'bvn':
      steps = led(whole ? 'sayWholeBvn' : 'sayBvn', govIdSteps(value, whole, unsayable))
      break
    case 'nin':
      steps = led(whole ? 'sayWholeNin' : 'sayNin', govIdSteps(value, whole, unsayable))
      break
    case 'phone':
      steps = led('sayPhone', oneByOne(lastFour(value, true), GAP.digit, unsayable))
      break
    case 'account':
      steps = led('sayAccount', oneByOne(lastFour(value, true), GAP.digit, unsayable))
      break
    case 'reference':
      steps = led('sayReference', oneByOne(lastFour(value, false), GAP.digit, unsayable))
      break
    case 'amount':
      steps = led('sayAmount', amountSteps(value, unsayable))
      break
    case 'date':
      steps = led('sayDate', dateSteps(value, today, unsayable))
      break
    case 'name':
      steps = led('sayName', nameSteps(value, unsayable))
      break
    case 'email':
      steps = led('sayEmail', emailSteps(shown ?? '', unsayable))
      break
    case 'address':
      steps = [{ piece: 'sayAddress', gap: 0 }]
      break
  }
  // Nothing after the words before it: there is nothing to read.
  if (kind !== 'address' && steps.length < 2 && !unsayable.length) unsayable.push(value)
  return { steps, unsayable }
}

/** Several details, one after another, with a breath between them. `ask`: end with "Is that
 *  right?" (the read-back, where she is asking whether everything is correct). */
export function reading(details: readonly Detail[], { ask = false, today = new Date() }: { ask?: boolean; today?: Date } = {}): Reading {
  const steps: Step[] = []
  const unsayable: string[] = []
  for (const d of details) {
    const one = detailReading(d, today)
    unsayable.push(...one.unsayable)
    if (!one.steps.length) continue
    steps.push({ ...one.steps[0], gap: steps.length ? GAP.detail : 0 }, ...one.steps.slice(1))
  }
  if (ask && steps.length) steps.push({ piece: 'isRight', gap: GAP.detail })
  return { steps, unsayable }
}

/** The reading as words, in a language (what the customer hears): for tests, and to check by eye. */
export const wordsOf = (steps: readonly Step[], language: PieceLanguage = 'en') => steps.map((s) => piecesOf(language)[s.piece]).join(' ')
