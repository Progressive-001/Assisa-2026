// Assisa's people-led films: photographs and short clips of a bank hall, with every word, name and
// screen drawn over them in code. One component plays any of them; each film is a story
// (hands/story.ts):
//
// - "Not enough hands" (hands/hands.ts): the hall and its people. Three customers who are each
//   losing something by waiting, and the officer behind the glass.
// - "Behind the glass" (hands/glass.ts): the same Monday from the staff's side of the counter.
import { useEffect, useState } from 'react'
import { AbsoluteFill, continueRender, delayRender, useCurrentFrame, useVideoConfig } from 'remotion'
import { tw } from './film/light'
import Mix from './hands/Mix'
import Pictures from './hands/Picture'
import { Captions, CareCard, Clock, Close, Facts, FormScene, Headlines, People, PhoneNote } from './hands/Scenes'
import { OnTablet, VoiceLine } from './hands/Screen'
import { STAGE } from './hands/shots'
import { STORIES, type StoryId } from './hands/stories'
import { FPS, playing, voiceLevel, type Shape, type Story } from './hands/story'
import { lettering } from './theme'

export type PeopleFilmProps = { film: StoryId; shape: Shape }

/** Inter has arrived (the paper form is drawn on a canvas, which needs the real font). */
function useLettering(): boolean {
  const [ready, setReady] = useState(false)
  const [waiting] = useState(() => delayRender('Inter, for the film’s words'))
  useEffect(() => {
    void lettering().finally(() => {
      setReady(true)
      continueRender(waiting)
    })
  }, [waiting])
  return ready
}

export default function PeopleFilm({ film, shape }: PeopleFilmProps) {
  const story: Story = STORIES[film]
  const { width } = useVideoConfig()
  const t = useCurrentFrame() / FPS
  const ready = useLettering()
  const { W, H } = STAGE[shape]
  // Assisa's own screen sits on the tablet in some pictures; the line of the speaker's voice runs to it.
  const inside = Object.fromEntries(
    story.screens.map((s) => {
      const size = playing(story.shots.find((x) => x.id === s.shot)!)
      return [
        s.shot,
        <>
          <OnTablet quad={s.quad} words={s.words} level={s.live ? voiceLevel(story, t) : 0} t={t} />
          <VoiceLine from={s.line.from} to={s.line.to} t={t} on={tw(t, s.line.at, s.line.at + 0.6)} w={size.w} h={size.h} />
        </>,
      ]
    }),
  )
  const p = { story, shape, t }
  return (
    <AbsoluteFill style={{ backgroundColor: '#0c0d0f' }}>
      <div style={{ position: 'absolute', left: 0, top: 0, width: W, height: H, overflow: 'hidden', transformOrigin: '0 0', transform: `scale(${width / W})` }}>
        <Pictures story={story} shape={shape} t={t} inside={inside} />
        {story.extra?.({ shape, t })}
        <Headlines {...p} />
        {ready && <FormScene {...p} />}
        <CareCard {...p} />
        <PhoneNote {...p} />
        <People {...p} />
        <Close {...p} />
        <Clock {...p} />
        <Facts {...p} />
        <Captions {...p} />
        {/* In and out through black. */}
        <AbsoluteFill style={{ backgroundColor: '#000', opacity: Math.max(1 - tw(t, 0, 0.5), tw(t, story.end - 0.5, story.end - 0.05)) }} />
      </div>
      <Mix story={story} t={t} />
    </AbsoluteFill>
  )
}
