// What a cut of the film is made with: its shape (layout), its design (look), and its cut (which
// stretches of the film's clock it plays). Every scene reads these, so one set of scenes makes the
// wide film, the tall film, the teaser, and each design.
import { createContext, useContext } from 'react'
import { useCurrentFrame } from 'remotion'
import { BEAT, FPS, T } from './clock'
import { WIDE, type Layout } from './layout'
import type { Light } from './light'
import { LOOKS, tone, type Look } from './look'

/** A stretch of the film's clock, in seconds. */
export type Stretch = [number, number]

export type Cut = {
  /** How long the cut runs (seconds). */
  length: number
  /** The film's time at this moment of the cut. */
  time: (seconds: number) => number
  /** When, in the cut, a moment of the film plays; null if the cut leaves it out. */
  place: (film: number) => number | null
  /** The joins between stretches (seconds into the cut): the picture dips to dark across each. */
  joins: number[]
}

/** A cut that plays these stretches of the film, one after another. */
export function cutOf(stretches: Stretch[]): Cut {
  const starts: number[] = []
  let length = 0
  for (const [a, b] of stretches) {
    starts.push(length)
    length += b - a
  }
  return {
    length,
    time: (s) => {
      for (let i = stretches.length - 1; i >= 0; i--) if (s >= starts[i]) return Math.min(stretches[i][1], stretches[i][0] + (s - starts[i]))
      return stretches[0][0]
    },
    place: (film) => {
      for (let i = 0; i < stretches.length; i++) if (film >= stretches[i][0] && film < stretches[i][1]) return starts[i] + (film - stretches[i][0])
      return null
    },
    joins: starts.slice(1),
  }
}

/** The whole film. */
export const WHOLE: Cut = cutOf([[0, T.end]])

/**
 * The 15-second teaser: the pen and the first screen of real hands; the question, Assisa and the
 * name written as it is said; the tick; her mark. The joins sit on the music's beat: the first is
 * where the second screen would land, and the tick's stretch is sized so the mark lands on a beat.
 */
export const TEASER: Cut = (() => {
  const hook: Stretch = [0, T.screens[1]]
  const say: Stretch = [T.ask1, T.sayName.gone]
  const lead = 0.3
  const soFar = hook[1] - hook[0] + (say[1] - say[0])
  const lift = hook[1] - hook[0] + (T.lift - T.ask1)
  const beats = Math.ceil((soFar + 1 + lead - lift) / BEAT)
  const tick = lift + beats * BEAT - lead - soFar
  return cutOf([hook, say, [T.checked + 0.4 - tick, T.checked + 0.4], [T.logo - lead, T.land + 0.7]])
})()

export type Setup = { L: Layout; look: Look; cut: Cut; light: Light | null }

export const FilmContext = createContext<Setup>({ L: WIDE, look: LOOKS.night, cut: WHOLE, light: null })
export const useFilm = () => useContext(FilmContext)

/** Now, on the film's clock (seconds). */
export function useT(): number {
  const { cut } = useFilm()
  return cut.time(useCurrentFrame() / FPS)
}

/** The colours things take on the stage as it is now. */
export function useTone() {
  const { look } = useFilm()
  return tone(look, useT())
}
