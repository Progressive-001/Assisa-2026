import { createStore } from '../modelStatus'
import { compare, emptyPrint, fade, merge, type Print } from './voiceprint'

/** A copy of a print, so one can be worked on without changing what it was copied from. */
const clone = (p: Print): Print => ({ ...p, sum: p.sum.slice(), sq: p.sq.slice(), pitches: p.pitches.slice() })

// Assisa's memory of one conversation's voices, held only in this browser tab's memory:
//  - the customer's voiceprint, learned from their first answers and kept up to date;
//  - the "echo" of Assisa's own voice as the microphone hears it from the speakers.
// Both are forgotten when the conversation ends or another one opens. Nothing is saved or sent.

/** Voiced speech needed before Assisa knows the customer's voice (~1.5 s, e.g. "Speak" and their name). */
const READY_FRAMES = 45
/**
 * Turns of speech it takes to know the customer's voice. One is not enough: a phone playing an
 * Instagram video beside them, or a television, used to answer the first question at the screen and
 * be taken for the customer — after which their own voice was doubted or left out for the rest of
 * the conversation. Two answers from close by, agreeing with each other, are a person.
 */
const READY_TURNS = 2
/** Older speech fades once the print has this much (~20 s), so it follows the customer's voice. */
const KEEP_FRAMES = 600

/** Below this, the same voice as the customer's; above OTHER, a different voice; between, unsure. */
export const SAME = 1.2
export const OTHER = 1.7
/** This much quieter than the customer (dB) usually means farther from the screen. */
export const FAR_DB = 6

export type Who = 'customer' | 'unsure' | 'other' | 'unknown'
export type Judgement = { who: Who; score: number; levelGap: number; far: boolean }

/** For the staff panel: how listening is focusing. Counts only, never content. */
export type FocusStatus = { learned: boolean; ignored: number; echoes: number }
export const focusStatus = createStore<FocusStatus>({ learned: false, ignored: 0, echoes: 0 })

export class FocusSession {
  customer = emptyPrint()
  echo = emptyPrint()
  /** The loud moments of Assisa's echo at the microphone (dBFS), while she talks. */
  echoPeak = Number.NaN
  /** A different voice answering from close by, twice in a row, becomes the customer's voice
   *  (a companion took over, or staff answered the first question). */
  private newcomer = emptyPrint()
  private newcomerTurns = 0
  /** Speech heard while the voice was still being learned, and how many turns it came from. */
  private learning = emptyPrint()
  private learningTurns = 0
  private counts = { ignored: 0, echoes: 0 }

  get ready() {
    return this.customer.n >= READY_FRAMES && this.learningTurns >= READY_TURNS
  }

  judge(p: Print): Judgement {
    if (!this.ready || p.n < 6) return { who: 'unknown', score: 0, levelGap: 0, far: false }
    const { score, levelGap } = compare(this.customer, p)
    const who: Who = score < SAME ? 'customer' : score > OTHER ? 'other' : 'unsure'
    return { who, score, levelGap, far: levelGap > FAR_DB }
  }

  /** Is this Assisa's own voice coming back from the speakers, rather than the customer? */
  soundsLikeEcho(p: Print): boolean {
    if (this.echo.n < 15 || p.n < 6) return false
    const toEcho = compare(this.echo, p).score
    const toCustomer = this.ready ? compare(this.customer, p).score : Infinity
    return toEcho < SAME && toEcho < toCustomer
  }

  hearEcho(p: Print) {
    merge(this.echo, p)
    fade(this.echo, KEEP_FRAMES)
  }

  /** Follows the echo's loud moments: up at once, down slowly (~1 dB a second). */
  noteEchoLevel(db: number) {
    this.echoPeak = Number.isNaN(this.echoPeak) ? db : Math.max(db, this.echoPeak - 0.03)
  }

  /** A turn was understood and answered: learn from it. `who` is how it was judged. */
  learn(p: Print, who: Who, near: boolean) {
    if (!p.n) return
    if (!this.ready) {
      // Still being learned. Whoever speaks here may be a video playing beside the customer, so two
      // things are kept apart: what the first answer taught (standing in for the customer, so they
      // are not doubted twice while she is unsure), and what has been heard since. The customer's
      // voice is only settled on once two answers agree.
      const settled = this.learning.n
        ? compare(this.learning, p)
        : null
      if (!this.learning.n) {
        this.customer = clone(p)
        this.learning = clone(p)
        this.learningTurns = 1
      } else if (settled && settled.score < OTHER && Math.abs(settled.levelGap) <= FAR_DB + 4) {
        // Agrees with what came before: it is the same speaker, so this is the customer.
        const same = clone(this.learning)
        merge(same, p)
        this.customer = clone(same)
        this.learning = same
        this.learningTurns++
      } else if (this.learning.db - p.db <= FAR_DB + 4) {
        // A different voice from the first one, close by. Either the customer is the new voice and
        // the video was the first, or the other way about; a second answer decides it. (A voice
        // much quieter than what has been heard is farther off — a television across the room —
        // and never takes the customer's place.)
        merge(this.newcomer, p)
        if (++this.newcomerTurns >= 2) {
          this.customer = clone(this.newcomer)
          this.learning = clone(this.newcomer)
          this.learningTurns = READY_TURNS
          this.newcomer = emptyPrint()
          this.newcomerTurns = 0
        }
      }
    } else if (who === 'customer') {
      merge(this.customer, p)
      fade(this.customer, KEEP_FRAMES)
      this.newcomerTurns = 0
      this.newcomer = emptyPrint()
    } else if (near && (who === 'other' || who === 'unsure')) {
      merge(this.newcomer, p)
      if (++this.newcomerTurns >= 2) {
        this.customer = this.newcomer
        this.newcomer = emptyPrint()
        this.newcomerTurns = 0
      }
    }
    this.report()
  }

  /** Count an event for the staff panel: another voice left out, or Assisa's echo not taken as a cut-in. */
  count(key: 'ignored' | 'echoes') {
    this.counts[key]++
    this.report()
  }

  report() {
    if (current?.session === this) focusStatus.set({ learned: this.ready, ...this.counts })
  }
}

let current: { id: string; session: FocusSession } | null = null

/** The voice memory for this conversation (a new one, empty, for a new conversation). */
export function focusOn(id: string): FocusSession {
  if (current?.id !== id) {
    current = { id, session: new FocusSession() }
    focusStatus.set({ learned: false, ignored: 0, echoes: 0 })
  }
  return current.session
}

/** The session in use (one is made if none was opened, e.g. in tests). */
export const activeSession = () => current?.session ?? focusOn('default')

/** Learn the customer's voice again from their next answers (staff asked: someone else is answering now). */
export function relearnVoice() {
  if (!current) return
  current.session = new FocusSession()
  current.session.report()
}

/** Forget the conversation's voices: the conversation closed. */
export function forgetVoices() {
  current = null
  focusStatus.set({ learned: false, ignored: 0, echoes: 0 })
}
