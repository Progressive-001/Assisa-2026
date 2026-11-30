// "Read it to me", from the customer's details to her voice in the customer's ear, all on the tablet:
//   details → a run of pieces (join.ts) → one sound from the pieces in memory (clips.ts) → played.
// No request of any kind is made here. If the reading can't be made whole (a piece isn't on the
// tablet, or the detail has something no piece says), nothing of it is read, by any voice: she says
// her fixed line asking a member of staff to read the details out instead.

import { heldPieces, heldStaffLine, joinSound } from './clips'
import { reading, type Detail } from './join'
import type { PieceLanguage } from './pieces'

export type ReadOutHow = { language: PieceLanguage; voice: string | undefined; ask?: boolean; today?: Date }
/** `play`: a sound through the tablet's audio output (resolves when it ends or is stopped).
 *  `sayStaffLine`: her fixed staff-read line, by her usual voice, when its recording isn't held. */
export type ReadOutWith = { play: (sound: Float32Array) => Promise<unknown>; sayStaffLine: () => Promise<unknown> }

/** 'read': the details were read. 'staff': they couldn't be, and she asked for a member of staff. */
export async function readOut(details: readonly Detail[], { language, voice, ask = false, today }: ReadOutHow, how: ReadOutWith): Promise<'read' | 'staff'> {
  const plan = reading(details, { ask, today })
  const joined = voice && !plan.unsayable.length ? joinSound(plan.steps, heldPieces(language, voice)) : { missing: [] }
  if (joined.sound) {
    await how.play(joined.sound)
    return 'read'
  }
  const staff = voice ? heldStaffLine(language, voice) : undefined
  await (staff ? how.play(staff) : how.sayStaffLine())
  return 'staff'
}
