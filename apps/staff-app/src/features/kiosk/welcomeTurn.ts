// The welcome turns between English and Pidgin, with one Start button in the language on screen.
// A visitor who reads "Start in English" and taps just as the screen turns should still start in
// English: the language they read. Pure, so it is tested without a screen.
import type { Language } from '../language/lines'

/** How long after a turn a tap still means the language that was on screen just before it. */
export const TURN_GRACE_MS = 1200

/** What the welcome remembers of its turns: the language on screen, the one before it (none before
 *  the first turn), and when it turned (ms, on the page's own clock). */
export type Turned = { shown: Language; before?: Language; at: number }

/** The screen shows `shown` now: the same note if nothing turned, else a new one with what was
 *  shown before and the time. */
export function noteTurn(last: Turned, shown: Language, now: number): Turned {
  return last.shown === shown ? last : { shown, before: last.shown, at: now }
}

/** The language a tap on Start begins in: the one chosen on the switch; else the one shown just
 *  before the last turn, if the screen turned less than `TURN_GRACE_MS` ago; else the one shown. */
export function startLanguage({ shown, before, turnedAt, now, chosen }: {
  shown: Language
  /** The language shown before the last turn, if there has been one. */
  before?: Language
  /** When the screen last turned (ms, on the same clock as `now`). */
  turnedAt: number
  now: number
  chosen?: Language
}): Language {
  if (chosen) return chosen
  if (before && now - turnedAt < TURN_GRACE_MS) return before
  return shown
}
