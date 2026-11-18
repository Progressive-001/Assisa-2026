// Every cut, in every shape and design it is made in. Open them all in Remotion Studio (npm run studio).
import { Composition } from 'remotion'
import Film, { type FilmProps } from './Film'
import { DURATION, FPS } from './film/clock'
import { TEASER } from './film/setup'

const teaser = Math.ceil(TEASER.length * FPS)
const cuts: { id: string; frames: number; width: number; height: number; props: FilmProps }[] = [
  // "Say it": the film. One take, one line of light, Assisa's own voice. Wide, and tall for a phone.
  { id: 'Film-16x9', frames: DURATION, width: 1920, height: 1080, props: { shape: 'wide', look: 'night', cut: 'whole' } },
  { id: 'Film-9x16', frames: DURATION, width: 1080, height: 1920, props: { shape: 'tall', look: 'night', cut: 'whole' } },
  // The 15-second teaser: chosen stretches of the same film.
  { id: 'Teaser-9x16', frames: teaser, width: 1080, height: 1920, props: { shape: 'tall', look: 'night', cut: 'teaser' } },
  { id: 'Teaser-16x9', frames: teaser, width: 1920, height: 1080, props: { shape: 'wide', look: 'night', cut: 'teaser' } },
  // Two more designs of the same film, to choose between (film/look.ts).
  { id: 'FilmDay-16x9', frames: DURATION, width: 1920, height: 1080, props: { shape: 'wide', look: 'day', cut: 'whole' } },
  { id: 'FilmPop-16x9', frames: DURATION, width: 1920, height: 1080, props: { shape: 'wide', look: 'pop', cut: 'whole' } },
]

export function Root() {
  return (
    <>
      {cuts.map((c) => (
        <Composition key={c.id} id={c.id} component={Film} durationInFrames={c.frames} fps={FPS} width={c.width} height={c.height} defaultProps={c.props} />
      ))}
    </>
  )
}
