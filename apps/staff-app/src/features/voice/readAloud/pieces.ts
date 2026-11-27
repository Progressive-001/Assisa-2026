// Her recorded pieces, for "Read it to me" (Bank Privacy Mode): what each is called, how it is
// recorded, and the name of its sound file. The words themselves are in the language files, in one
// place (`pieces` in en.ts; pcm.ts has the same set in her Pidgin delivery).
//
// Each piece is recorded on its own, once, in her usual voice (npm run voice:record -- --pieces), and
// ships with the app in public/voice beside her other recordings. The tablet joins them into the
// customer's details (join.ts) and plays them from memory (clips.ts): nothing of the customer's is
// ever sent anywhere to be said. No piece holds anything of anyone's.
//
// Read by scripts too, so its imports name their files in full (.ts).

import { EN } from '../../language/lines/en.ts'
import { PCM } from '../../language/lines/pcm.ts'
import { clipId } from '../tts/clipId.ts'

export type PieceKey = keyof typeof EN.pieces
export type PieceLanguage = 'en' | 'pcm'

/** The voice service and voice the pieces are recorded with (the same as her shipped lines). */
export const PIECE_PROVIDER = 'openai'

/** The set, in a language. */
export const piecesOf = (language: PieceLanguage): Record<PieceKey, string> => (language === 'pcm' ? PCM.pieces : EN.pieces)

/** Every piece's name (the same in both languages). */
export const PIECE_KEYS = Object.keys(EN.pieces) as PieceKey[]

const LETTER = /^[A-Z]$/
/** How a piece is said. Each one is a word in the middle of a sentence that is joined later, so it is
 *  said level and even, never as the end of a sentence (a falling or rising last word sounds broken
 *  when the next piece follows it). Kept short: the server takes 300 characters. */
export function pieceStyle(key: PieceKey): string {
  const level = 'calm, clear and level, as one word in the middle of a sentence read slowly to someone; no rise or fall at the end; no breath or pause before or after'
  if (LETTER.test(key)) return `the name of one letter of the alphabet, as when spelling a name aloud (Z is "zed"); ${level}`
  if (key === 'isRight') return 'a gentle, warm question to finish reading the details back; even pace'
  if (key === 'sayAddress') return 'warm, helpful and even; a short complete sentence'
  if (key.startsWith('say') || key === 'emailEnds') return `the opening words of a sentence that carries on straight after; ${level}`
  return level
}

/** The name of a piece's sound file (public/voice/<id>.pcm), for the voice it is said in. */
export function pieceClipId(key: PieceKey, language: PieceLanguage, voice: string): string {
  return clipId(PIECE_PROVIDER, voice, pieceStyle(key), '', language === 'pcm' ? 'pcm' : '', piecesOf(language)[key])
}
