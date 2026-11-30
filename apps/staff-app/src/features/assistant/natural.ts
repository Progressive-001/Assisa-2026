// How Assisa varies the small words of a conversation, so she doesn't sound like a sequence of
// prepared responses: who opens a sentence, and now and then a filler ("Mm-hmm.", "Hmm…", "Right.").
//
// Every line chosen here is a FIXED line from the language files (`natural` in en.ts and pcm.ts), so
// each can be recorded once, approved for the outside voice in Bank Privacy Mode
// (features/privacy/approvedLines.ts picks them up with every other fixed line), and checked by a
// native speaker. Nothing here writes a detail, changes a value or decides what happens next: only
// which of a few equivalent fixed wordings is said.
//
// The rules:
//   · never the same opening word as her last message, and never the same line twice in one reply;
//   · a filler about one turn in four, and only where it fits: noting an ordinary answer, carrying on
//     without a detail, asking again, moving on. Never on a confirmation, a read-back, a correction,
//     a check of a value, or when someone is upset;
//   · the choice is random in use, and deterministic under test (setNaturalRandom).

import { lines as L } from '../language/lines'
import type { AssistedRequest } from '../../types'

/** The situations with a pool of lines (keys of `natural` in en.ts). */
export type Situation = 'noted' | 'corrected' | 'declined' | 'empathy' | 'understood' | 'clarify' | 'transition'

/** Where a filler may open the line (keys of `natural.fillers`). Nowhere else. */
type FillerSituation = 'noted' | 'understood' | 'declined' | 'clarify' | 'transition'
const FILLER_OK: ReadonlySet<Situation> = new Set<Situation>(['noted', 'understood', 'declined', 'clarify', 'transition'])

/** About one turn in four. */
export const FILLER_RATE = 0.25

let random: () => number = Math.random
/** For tests: the random source (0 ≤ r < 1). Left out: Math.random. */
export function setNaturalRandom(source?: () => number) {
  random = source ?? Math.random
}

type Turn = { previous: string; used: Set<string>; filled: boolean }
/** The turn being answered (naturally); outside one, each line is chosen afresh. */
let inTurn: Turn | undefined
const fresh = (): Turn => ({ previous: '', used: new Set(), filled: false })
let turn: Turn = fresh()

/** The opening word of a line: "okay" for "Okay, I understand.". */
const openingWord = (text: string) => (text.trim().match(/[\p{L}'’-]+/u)?.[0] ?? '').toLowerCase().replace(/’/g, "'")

/** Her last message in the conversation, if any. */
export function lastSaid(request: Pick<AssistedRequest, 'chat'>): string {
  for (let i = request.chat.length - 1; i >= 0; i--) if (request.chat[i].from === 'assistant') return request.chat[i].text
  return ''
}

/** Answer one turn: the lines chosen inside avoid repeating her last message (`previous`). */
export function naturally<T>(previous: string, answer: () => T): T {
  const was = inTurn
  inTurn = { previous, used: new Set([openingWord(previous)]), filled: false }
  try {
    return answer()
  } finally {
    inTurn = was
  }
}

/** One of `pool`, avoiding opening words used just before. */
function pick(pool: readonly string[]): string {
  const fresh = pool.filter((line) => !turn.used.has(openingWord(line)))
  const from = fresh.length ? fresh : pool
  const chosen = from[Math.min(from.length - 1, Math.floor(random() * from.length))]
  turn.used.add(openingWord(chosen))
  return chosen
}

/**
 * A line for this situation, from its pool. `filler`: a filler may open it (the caller says whether
 * the moment allows one: never for a value that must be heard precisely). At most one filler a
 * reply, never the one her last message opened with.
 */
export function natural(situation: Situation, { filler = false }: { filler?: boolean } = {}): string {
  turn = inTurn ?? fresh()
  const pools = L.natural
  const line = pick(pools[situation])
  if (!filler || turn.filled || !FILLER_OK.has(situation)) return line
  // Low numbers choose the first line of a pool; a filler only at the top of the range.
  if (random() < 1 - FILLER_RATE) return line
  const fillers = pools.fillers[situation as FillerSituation].filter((f) => openingWord(f) !== openingWord(line) && !turn.used.has(openingWord(f)))
  if (!fillers.length) return line
  const f = fillers[Math.min(fillers.length - 1, Math.floor(random() * fillers.length))]
  turn.filled = true
  turn.used.add(openingWord(f))
  // A noted answer: the filler takes the opener's place ("Mm-hmm. I've noted …"); elsewhere it comes first.
  return situation === 'noted' ? f : `${f} ${line}`
}

/** Is this the opening of one of her pools, or a filler (for tests and the phrase list)? */
export const isFiller = (text: string) => Object.values(L.natural.fillers).some((list) => list.includes(text))

/** Words that say the customer is upset or frightened about their money: she answers with care, not
 *  with a filler, and never with a promise she can't keep. */
const DISTRESS =
  /\b(disappear(ed)?|vanish(ed)?|missing|stolen|steal|scam(med)?|fraud|hack(ed)?|wiped|worried|scared|afraid|panic(king)?|desperate|help me|please help|i don'?t know what happened|all my money|my (whole|entire) (salary|savings))\b|\bi no know wetin happen\b|\bmy money don (loss|lost|vanish|disappear)\b/i

export const distressed = (text: string) => DISTRESS.test(text.replace(/’/g, "'"))

const lastOf = new Map<readonly string[], string>()
/** One line of a pool, never the one this pool gave last time (so "it's on the screen" isn't said
 *  the same way turn after turn). Random in use, deterministic under test (setNaturalRandom). */
export function vary(pool: readonly string[]): string {
  const from = pool.length > 1 ? pool.filter((line) => line !== lastOf.get(pool)) : pool
  const chosen = from[Math.min(from.length - 1, Math.floor(random() * from.length))]
  lastOf.set(pool, chosen)
  return chosen
}
