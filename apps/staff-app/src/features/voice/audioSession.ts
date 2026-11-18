// How the page's sound is treated by an iPhone or iPad.
//
// Safari plays Web Audio (Assisa's voice) as "ambient" sound: with the ring/silent switch on silent,
// an iPhone mutes it, and the customer sees her talking and hears nothing. Safari 17 and later let a
// page say its sound is the point of the page ("playback"), which plays whatever the switch says,
// like a video does. While the microphone is open the choice goes back to Safari's own ("auto"),
// which records and plays together, exactly as it always has; afterwards, back to "playback".
//
// Other browsers (and older Safari) have no `navigator.audioSession`: nothing changes there.

type AudioSessionLike = { type: string }

/** What the page is doing with sound: Assisa speaking, or the microphone open. */
export type SoundUse = 'speaking' | 'listening'

/** Tell the device how to treat the page's sound now. Returns the type set, or null when the
 *  browser has no such setting. `nav`: the navigator (a stand-in in the tests). */
export function setSoundUse(use: SoundUse, nav: unknown = typeof navigator === 'undefined' ? undefined : navigator): string | null {
  const session = (nav as { audioSession?: AudioSessionLike } | undefined)?.audioSession
  if (!session || typeof session.type !== 'string') return null
  const want = use === 'listening' ? 'auto' : 'playback'
  try {
    if (session.type !== want) session.type = want
  } catch {
    // Refused (an older version, or a setting it doesn't know): leave it as the browser had it.
    return null
  }
  return session.type
}
