// How high the voice bars stand: they move with a voice, and are still when nobody is talking.
// Only loudness is used (0 silent, 1 loud), never the sound itself.

/** A still bar's height, as a part of its full height. */
export const REST = 0.28;
/** Below this it is silence, however quiet the room. */
const SILENCE = 0.035;
/** The loudest a room's own hum (a fan, the air conditioner) is taken to be. */
const MOST_HUM = 0.12;

export interface VoiceMeter {
  /** The height to draw for a loudness: 0 when nobody is talking. Called once a frame. */
  next: (loudness: number, seconds: number) => number;
}

/** Follows a voice: up at once, down softly, and deaf to a steady hum. */
export function createVoiceMeter(): VoiceMeter {
  let hum = 0;
  let shown = 0;
  return {
    next(loudness, seconds) {
      // The hum is the quietest it gets: learned at once when the room goes quiet, and slowly when it does not, so
      // that a long answer is never taken for one.
      hum = loudness < hum ? loudness : Math.min(MOST_HUM, hum + (loudness - hum) * Math.min(1, seconds / 4));
      const gate = Math.max(SILENCE, hum * 1.8);
      const voice = loudness > gate ? Math.min(1, 0.25 + (loudness - gate) * 1.6) : 0;
      shown += (voice - shown) * Math.min(1, seconds * (voice > shown ? 25 : 9));
      if (voice === 0 && shown < 0.02) shown = 0;
      return shown;
    },
  };
}

/** One bar's height for what the meter shows. Each bar sways in its own time, and only as far as the voice carries. */
export const barScale = (shown: number, bar: number, at: number): number =>
  shown === 0 ? REST : Math.min(1, REST + (1 - REST) * shown * (0.62 + 0.38 * Math.sin(at * 11 + bar * 1.9)));
