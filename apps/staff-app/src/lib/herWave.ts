// The shape of Assisa's line on the /try welcome.
//
// It is a straight line while she is silent. While she speaks it makes waves that travel along it,
// highest in the middle and flat at both ends, and it is straight again when she stops. These are
// the sums only: HerWave.tsx draws them.

/** The drawing is 560 wide and 44 high, with the line through the middle. */
export const WAVE_WIDTH = 560
export const WAVE_HEIGHT = 44
const MIDDLE = WAVE_HEIGHT / 2
/** The straight line: what is drawn whenever she is not speaking. */
export const STRAIGHT = `M0 ${MIDDLE}H${WAVE_WIDTH}`

/** How far the highest wave goes from the middle, in the drawing's own units. */
const REACH = 17
/** One point every 4 units: close enough that the curve looks smooth at any size. */
const STEP = 4

/**
 * The line at one moment. `level` is how strongly she is speaking (0 is silent, 1 is full) and
 * `seconds` moves the waves along. A level of 0 is exactly the straight line.
 */
export function wavePath(level: number, seconds: number): string {
  if (!(level > 0.002)) return STRAIGHT
  let d = ''
  for (let x = 0; x <= WAVE_WIDTH; x += STEP) {
    // Highest in the middle, and nothing at either end, so the line always starts and ends straight.
    const fromMiddle = (x - WAVE_WIDTH / 2) / 120
    const here = Math.exp(-fromMiddle * fromMiddle) * Math.sin((Math.PI * x) / WAVE_WIDTH)
    // One long wave with a shorter one on it, moving at different speeds: a voice, not a ripple.
    const wave = Math.sin(x / 7.4 - seconds * 9) * 0.78 + Math.sin(x / 3.9 + seconds * 13) * 0.22
    const y = MIDDLE + level * REACH * here * wave
    d += `${x === 0 ? 'M' : 'L'}${x} ${Math.round(y * 100) / 100}`
  }
  return d
}

/**
 * How strongly she is speaking at one moment while she speaks: it rises and falls the way talk
 * does, between two fifths and full, and never sits still. (It follows that she is speaking, not
 * the loudness of each word: the sound itself is not measured.)
 */
export function voiceLevel(seconds: number): number {
  const level = 0.72 + 0.2 * Math.sin(seconds * 7.3) + 0.1 * Math.sin(seconds * 17.1 + 1.3)
  return Math.min(1, Math.max(0.4, level))
}
