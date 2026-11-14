// How loud the customer is right now, as the microphone hears them: a number from 0 (silent) to 1
// (loud), for the live circle to move with their voice. Only the loudness is kept, never the sound.
// (Assisa's own loudness comes from the player: speakingLevel in tts/player.ts.)

let level = 0
let at = 0

/** The loudness of one frame from the microphone (micRecorder.ts). */
export function noteHeard(samples: Float32Array) {
  let sum = 0
  for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i]
  // A normal speaking voice is around 0.02–0.1 RMS; scaled so it fills most of the range.
  level = Math.min(1, Math.sqrt(sum / Math.max(1, samples.length)) * 8)
  at = performance.now()
}

/** The microphone closed: silent. */
export function stopHearing() {
  level = 0
}

/** How loud the customer is now (silent if the microphone hasn't sent anything for a moment). */
export function hearingLevel(): number {
  return performance.now() - at > 250 ? 0 : level
}
