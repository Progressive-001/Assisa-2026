// Every film, in every shape it is made in. Open them all in Remotion Studio (npm run studio).
import { Composition } from 'remotion'
import Film, { type FilmProps } from './Film'
import Hands, { type HandsProps } from './Hands'
import { DURATION, FPS } from './film/clock'
import { DURATION as HANDS_DURATION } from './hands/clock'

const cuts: { id: string; width: number; height: number; props: FilmProps }[] = [
  // "Say it": one customer's Monday morning, told twice. Wide, and tall for a phone.
  { id: 'Film-16x9', width: 1920, height: 1080, props: { shape: 'wide', look: 'slate' } },
  { id: 'Film-9x16', width: 1080, height: 1920, props: { shape: 'tall', look: 'slate' } },
]
const hands: { id: string; width: number; height: number; props: HandsProps }[] = [
  // "Not enough hands": the hall and its people, in photographs. Wide, and tall for a phone.
  { id: 'Hands-16x9', width: 1920, height: 1080, props: { shape: 'wide' } },
  { id: 'Hands-9x16', width: 1080, height: 1920, props: { shape: 'tall' } },
]

export function Root() {
  return (
    <>
      {cuts.map((c) => (
        <Composition key={c.id} id={c.id} component={Film} durationInFrames={DURATION} fps={FPS} width={c.width} height={c.height} defaultProps={c.props} />
      ))}
      {hands.map((c) => (
        <Composition key={c.id} id={c.id} component={Hands} durationInFrames={HANDS_DURATION} fps={FPS} width={c.width} height={c.height} defaultProps={c.props} />
      ))}
    </>
  )
}
