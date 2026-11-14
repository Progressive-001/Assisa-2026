// Whose turn it is in a spoken conversation, and the words under the turn line. Kept apart from the
// screen so it can be tested: the hard case is a microphone that can't be used (not allowed on this
// tablet, or none), where the screen must never say "just talk" or "listening".
import type { Lines } from '../language/lines'

export type Turn = 'speaking' | 'hearing' | 'listening' | 'thinking' | 'waiting' | 'muted' | 'resting'

export type TurnNow = {
  /** Assisa is talking. */
  speaking: boolean
  /** The customer turned the microphone off themselves. */
  muted: boolean
  /** The microphone can't be used here: listening was refused, or failed. */
  micDown: boolean
  /** Listening paused by itself after a long silence. */
  resting: boolean
  /** The microphone is open, and (hearing) a voice is coming through. */
  listening: boolean
  hearing: boolean
  /** Assisa is working out her answer. */
  thinking: boolean
  /** It is the customer's turn to answer. */
  canTalk: boolean
}

/** What the turn line shows. With the microphone down it never shows listening, hearing or resting:
 *  nobody is being heard. */
export function turnOf(t: TurnNow): Turn {
  if (t.speaking) return 'speaking'
  if (t.muted) return 'muted'
  if (t.micDown) return t.thinking ? 'thinking' : 'waiting'
  if (t.resting) return 'resting'
  if (t.listening) return t.hearing ? 'hearing' : 'listening'
  return t.thinking ? 'thinking' : 'waiting'
}

/** The words under it. The customer's turn with the microphone down: say so, and ask them to type. */
export function turnWords(t: TurnNow, T: Lines): string {
  const turn = turnOf(t)
  if (turn === 'waiting') return t.canTalk ? (t.micDown ? T.liveMicOff : T.liveTapToTalk) : T.liveWaiting
  return { speaking: T.liveSpeaking, muted: T.liveMuted, resting: T.liveResting, hearing: T.liveHearing, listening: T.liveListening, thinking: T.liveThinking }[turn]
}
