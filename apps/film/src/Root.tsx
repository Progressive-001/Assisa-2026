// Every cut, in every shape it is published in. Open them all in Remotion Studio (npm run studio).
import { Composition } from 'remotion'
import Film from './Film'
import { DURATION } from './film/clock'
import Teaser from './Teaser'
import { FPS, TEASER } from './timeline'

export function Root() {
  return (
    <>
      {/* "Say it": the film. One take, one line of light, Assisa's own voice. */}
      <Composition id="Film-16x9" component={Film} durationInFrames={DURATION} fps={FPS} width={1920} height={1080} />
      {/* The 15-second teaser: the website's hero, and social media. */}
      <Composition id="Teaser-16x9" component={Teaser} durationInFrames={TEASER.duration} fps={FPS} width={1920} height={1080} />
      <Composition id="Teaser-1x1" component={Teaser} durationInFrames={TEASER.duration} fps={FPS} width={1080} height={1080} />
      <Composition id="Teaser-9x16" component={Teaser} durationInFrames={TEASER.duration} fps={FPS} width={1080} height={1920} />
    </>
  )
}
