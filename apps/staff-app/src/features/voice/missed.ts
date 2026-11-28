// The customer spoke and Assisa didn't get it. What she does next, so that a customer who can't
// read the screen is never left talking to a microphone that has quietly closed:
//
//  - their words were lost on the way (the listening service failed, twice): she says so at once,
//    aloud, and listens again;
//  - a voice was heard but no words came of it (often only a noise, or a quiet room): that is not
//    a failed answer. She listens on quietly; the second time in a row she offers, once in the
//    conversation, to type or tap instead, and never says "Sorry, I didn't catch that" for it (on
//    /try, 27 Nov 2026, she said it again and again to a visitor who hadn't said a word);
//  - a voice was left out as someone else's, three times running with nothing heard in between:
//    it may be the customer speaking softly, so she asks once (once in a conversation, never a nag);
//  - she can't listen at all just now (no listening service will answer): she says so once, aloud,
//    and asks them to type or get the staff member, rather than leave a notice on the screen.
//
// What she says: first "Sorry, I didn't catch that", then the offer to type or get the staff
// member; after that she listens on without repeating herself, and offers again only after
// several more misses. An answer that is heard starts all of this again.

export type Miss = 'lost' | 'no-words' | 'left-out' | 'cannot'
/** listen: quietly, again. say: "Sorry, I didn't catch that". offer: typing, or the staff member.
 *  cannot: "I can't hear you just now". nothing: she has said it already. */
export type MissAction = 'listen' | 'say' | 'offer' | 'cannot' | 'nothing'

export type Misses = {
  /** Misses since she last said anything about it (or since the customer was last heard). */
  quiet: number
  /** Times she has said so since the customer was last heard. */
  spoken: number
  /** She has asked once whether a left-out voice was the customer's (once in a conversation). */
  askedSoft: boolean
  /** She has said she can't listen just now (not said again until she has heard them by voice). */
  toldCannot: boolean
  /** She has offered typing or tapping for a voice with no words (once in a conversation). */
  offeredQuiet?: boolean
}

export const noMisses = (): Misses => ({ quiet: 0, spoken: 0, askedSoft: false, toldCannot: false, offeredQuiet: false })

/** The customer answered: start again (what was asked once in the conversation stays asked).
 *  `byVoice`: she heard them, so listening works again; typing an answer doesn't show that. */
export const heardAgain = (m: Misses, byVoice = true): Misses => ({ quiet: 0, spoken: 0, askedSoft: m.askedSoft, toldCannot: byVoice ? false : m.toldCannot, offeredQuiet: m.offeredQuiet })

/** After the offer she doesn't repeat herself until this many more misses. */
const AGAIN_AFTER = 3

export function onMiss(m: Misses, kind: Miss): { next: Misses; action: MissAction } {
  if (kind === 'cannot') return m.toldCannot ? { next: m, action: 'nothing' } : { next: { ...m, toldCannot: true }, action: 'cannot' }
  const quiet = m.quiet + 1
  const listen = { next: { ...m, quiet }, action: 'listen' as const }
  if (kind === 'left-out') {
    if (m.askedSoft || m.spoken > 0 || quiet < 3) return listen
    return { next: { ...m, quiet: 0, spoken: 1, askedSoft: true }, action: 'say' }
  }
  // A voice with no words is no answer at all: quiet, then the offer to type or tap, once.
  if (kind === 'no-words') {
    if (m.offeredQuiet || m.spoken > 0 || quiet < 2) return listen
    return { next: { ...m, quiet: 0, spoken: 1, offeredQuiet: true }, action: 'offer' }
  }
  // Words lost on the way are certain: she speaks at once.
  const due = kind === 'lost'
  if (!due) return listen
  if (m.spoken === 0) return { next: { ...m, quiet: 0, spoken: 1 }, action: 'say' }
  if (m.spoken === 1) return { next: { ...m, quiet: 0, spoken: 2 }, action: 'offer' }
  if (quiet < AGAIN_AFTER) return listen
  return { next: { ...m, quiet: 0, spoken: m.spoken + 1 }, action: 'offer' }
}
