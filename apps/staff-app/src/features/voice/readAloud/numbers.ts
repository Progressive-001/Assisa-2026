// The customer's own numbers (BVN, NIN, phone, account) in her recorded voice, for the form screen.
//
// The same pieces and the same joining as "Read it to me" (clips.ts, join.ts), but only the few pieces
// a number needs: ten digits, "double", "triple", and the words before each kind. The form screen asks
// for them ahead, when a form with such a box opens, so nothing about the number is in any request.
// Saying one makes no request at all: the sound is joined from what is already on the tablet.

import { fetchSound, joinSound, trimmed } from './clips'
import { reading, type Detail } from './join'
import { pieceClipId, type PieceKey, type PieceLanguage } from './pieces'
import { shippedIds } from '../tts/shipped'

/** The voice of the form screen's questions, which the pieces are recorded in. */
const VOICE = 'marin'

export const NUMBER_PIECES: readonly PieceKey[] = [
  'n0', 'n1', 'n2', 'n3', 'n4', 'n5', 'n6', 'n7', 'n8', 'n9', 'double', 'triple',
  'sayPhone', 'sayAccount', 'sayBvn', 'sayNin', 'sayWholeBvn', 'sayWholeNin',
]

const held = new Map<PieceLanguage, Map<PieceKey, Float32Array>>()
const loading = new Map<PieceLanguage, Promise<void>>()

/** Fetch what a number needs, in a language, once. What could not be fetched is tried again next time. */
export function loadNumbers(language: PieceLanguage): Promise<void> {
  const had = loading.get(language)
  if (had) return had
  const task = (async () => {
    const recorded = await shippedIds()
    const sounds = held.get(language) ?? new Map<PieceKey, Float32Array>()
    held.set(language, sounds)
    await Promise.all(
      NUMBER_PIECES.filter((k) => !sounds.has(k) && recorded.has(pieceClipId(k, language, VOICE))).map(async (k) => {
        const sound = await fetchSound(pieceClipId(k, language, VOICE))
        if (sound) sounds.set(k, trimmed(sound))
      }),
    )
    if (sounds.size < NUMBER_PIECES.length) loading.delete(language)
  })()
  loading.set(language, task)
  return task
}

/** The numbers as one sound, or null when any of it can't be said (a piece isn't on the tablet, or a
 *  number isn't a whole one): then nothing of it is said from pieces. */
export function numbersSound(numbers: readonly Detail[], language: PieceLanguage): Float32Array | null {
  const plan = reading(numbers)
  if (plan.unsayable.length) return null
  return joinSound(plan.steps, held.get(language) ?? new Map()).sound ?? null
}

/** For tests: forget everything loaded. */
export function forgetNumbers() {
  held.clear()
  loading.clear()
}
