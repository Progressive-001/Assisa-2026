// What a cut of the film is made with: its shape (layout), its design (look), and its cut (which
// stretches of the film's clock it plays). Every scene reads these, so one set of scenes makes the
// wide film, the tall film, and each design.
import { createContext, useContext } from 'react'
import { useCurrentFrame } from 'remotion'
import { FPS, T } from './clock'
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

/** A cut that plays these stretches of the film, one after another (a teaser is made this way). */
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

export type Setup = { L: Layout; look: Look; cut: Cut; light: Light | null }

export const FilmContext = createContext<Setup>({ L: WIDE, look: LOOKS.slate, cut: WHOLE, light: null })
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
