// Every cut, in every shape it is published in. Open them all in Remotion Studio (npm run studio).
import { Composition } from 'remotion'
import Explainer from './Explainer'
import Teaser from './Teaser'
import { EXPLAINER, FPS, TEASER } from './timeline'

export function Root() {
  return (
    <>
      {/* The 60-second explainer, for banks: landscape (the website, pitches) and portrait (LinkedIn on a phone). */}
      <Composition id="Explainer-16x9" component={Explainer} durationInFrames={EXPLAINER.duration} fps={FPS} width={1920} height={1080} />
      <Composition id="Explainer-9x16" component={Explainer} durationInFrames={EXPLAINER.duration} fps={FPS} width={1080} height={1920} />
      {/* The 15-second teaser: the website's hero, and social media. */}
      <Composition id="Teaser-16x9" component={Teaser} durationInFrames={TEASER.duration} fps={FPS} width={1920} height={1080} />
      <Composition id="Teaser-1x1" component={Teaser} durationInFrames={TEASER.duration} fps={FPS} width={1080} height={1080} />
      <Composition id="Teaser-9x16" component={Teaser} durationInFrames={TEASER.duration} fps={FPS} width={1080} height={1920} />
    </>
  )
}
