import type { Frame } from './frames'

// Is this frame speech? Speech is clearly above the room's own level AND sounds like a voice
// (it repeats at a pitch). Steady noise (fans, air conditioning, hum) raises the room level, so it
// stops counting; clicks (keyboards, printers, doors) are loud but don't repeat, so they never
// start a turn. Unvoiced sounds ("s", "f", "t") count only in the middle of voiced speech.

/** Quieter than this is never speech, however quiet the room (dBFS). */
const ABSOLUTE_MIN = -58
/** How far above the room level speech must be (dB). */
const MARGIN = 10
/** Voiced speech counts for this many frames after it, for the consonants between vowels. */
const CARRY = 6

export const voiceLike = (f: Frame) => f.voicing > 0.55 && f.flatness < 0.4 && f.pitch >= 70 && f.pitch <= 400

export class SpeechDetector {
  /** The room's level when nobody is speaking (dBFS). */
  floor = Number.NaN
  private sinceVoiced = Infinity

  /** `margin`: extra dB needed right now (more while Assisa is talking). `learn`: may the room level adapt. */
  push(f: Frame, margin = MARGIN, learn = true): { speech: boolean; voiced: boolean } {
    // First frame: a starting guess (digital silence or a customer already talking would mislead it).
    if (Number.isNaN(this.floor)) this.floor = Math.min(Math.max(f.db, -70), -35)
    const above = f.db - this.floor
    const loud = f.db > ABSOLUTE_MIN && above > margin
    const voiced = loud && voiceLike(f)
    this.sinceVoiced = voiced ? 0 : this.sinceVoiced + 1
    const speech = voiced || (loud && this.sinceVoiced <= CARRY)
    if (learn && !speech) {
      // Down quickly (it was speech, or the room got quieter); up slowly (steady noise).
      this.floor += f.db < this.floor ? (f.db - this.floor) * 0.3 : Math.min(f.db - this.floor, 20) * 0.03
    }
    return { speech, voiced }
  }
}
