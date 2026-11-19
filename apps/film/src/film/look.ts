// The film's three designs. The story, the clock and the light's path are the same in all of them;
// what changes is the stage and how things are lit.
//
// - slate: the film's design. A soft graphite stage, neither black nor white, that is a little dim
//          and heavy through the wait and lifts when Assisa arrives; the line is lime light.
// - night: a near-black stage lit from outside the frame; the line is lime light. (The first design.)
// - day:   a bright, soft-white stage with real shadows; the line is ink, and key words sit on a lime
//          marker.
// - pop:   two stages, black and lime, that swap in a circle opening out from the light, scene by
//          scene: black for the struggle, lime for the question, black for Assisa, lime behind the
//          counter, black for her mark.
import { C } from '../theme'
import { T } from './clock'

export type LookId = 'slate' | 'night' | 'day' | 'pop'

/** A change of stage: from `at`, over `over` seconds, a circle opens from where the light is. */
export type Wipe = { at: number; over: number; bright: boolean }

export type Look = {
  id: LookId
  /** The colour of the bright stage (when there is one). */
  stage: string
  wipes: Wipe[]
  /** Is the stage bright at `t`? (For a wipe, it turns halfway through.) */
  bright: (t: number) => boolean
}

const WIPES: Wipe[] = [
  { at: T.flat[0] - 0.3, over: 0.5, bright: true },
  { at: T.lift - 0.34, over: 0.46, bright: false },
  { at: T.route[0] - 0.12, over: 0.5, bright: true },
  { at: T.phone[0] + 0.1, over: 0.56, bright: false },
]

export const LOOKS: Record<LookId, Look> = {
  slate: { id: 'slate', stage: '#2b2f36', wipes: [], bright: () => false },
  night: { id: 'night', stage: C.void, wipes: [], bright: () => false },
  day: { id: 'day', stage: '#eef1f5', wipes: [], bright: () => true },
  pop: {
    id: 'pop',
    stage: C.lime,
    wipes: WIPES,
    bright: (t) => WIPES.reduce((on, w) => (t >= w.at + w.over / 2 ? w.bright : on), false),
  },
}

/** Near-black, for words and lines on a bright stage. */
export const INK = '#0b0c0d'

/** The colours things take on the stage as it is at `t`. */
export function tone(look: Look, t: number) {
  const bright = look.bright(t)
  return {
    bright,
    /** Words. */
    text: bright ? INK : C.white,
    soft: bright ? '#4b5058' : C.fog,
    /** The line the light draws: lime light at night, the form's ink by day, black on lime. */
    line: !bright ? C.lime : look.id === 'day' ? C.ink : INK,
    /** A soft shadow under things, on a bright stage. */
    shadow: look.id === 'day' ? 'rgba(15, 25, 50, 0.26)' : 'rgba(0, 0, 0, 0.3)',
  }
}
