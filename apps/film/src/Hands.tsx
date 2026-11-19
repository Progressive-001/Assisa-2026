// "Not enough hands": Assisa's second film, told with people. A real-looking bank hall on a Monday
// morning: forty people, every desk busy, and nobody at fault. We meet three customers who are each
// losing something by waiting, and the officer behind the glass. Then each of them says what
// happened, to Assisa, and her team receives every complaint complete.
//
// It is built from photographs and short clips (hands/shots.ts), with every word, name and screen
// drawn in code over them (hands/Scenes.tsx). Every moment is in hands/clock.ts.
import { useEffect, useState } from 'react'
import { AbsoluteFill, continueRender, delayRender, useCurrentFrame, useVideoConfig } from 'remotion'
import { tw } from './film/light'
import { FPS, T, voiceLevel, WORDS } from './hands/clock'
import Mix from './hands/Mix'
import Pictures from './hands/Picture'
import { Ask, Captions, CareCard, Clock, Close, Facts, FormScene, People, PhoneNote } from './hands/Scenes'
import { OnTablet, VoiceLine } from './hands/Screen'
import { SHOTS, STAGE, TABLET, type Shape } from './hands/shots'
import { lettering } from './theme'

export type HandsProps = { shape: Shape }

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

const size = (id: 'speak' | 'ngozi2') => {
  const s = SHOTS.find((x) => x.id === id)!
  return s.clip ? { w: s.clip.w, h: s.clip.h } : { w: s.w, h: s.h }
}

export default function Hands({ shape }: HandsProps) {
  const { width } = useVideoConfig()
  const t = useCurrentFrame() / FPS
  const ready = useLettering()
  const { W, H } = STAGE[shape]
  const speak = size('speak')
  const ngozi = size('ngozi2')
  // Assisa's own screen sits on the tablet in two pictures; the line of each voice runs to it.
  const inside = {
    speak: (
      <>
        <OnTablet quad={TABLET.speak!} words={WORDS.tablet.wetin} level={voiceLevel(t)} t={t} />
        <VoiceLine from={[742, 456]} to={[1150, 452]} t={t} on={tw(t, T.story - 0.1, T.story + 0.5)} w={speak.w} h={speak.h} />
      </>
    ),
    ngozi2: (
      <>
        <OnTablet quad={TABLET.ngozi2!} words={WORDS.tablet.wetin} level={0} t={t} />
        <VoiceLine from={[636, 374]} to={[990, 432]} t={t} on={tw(t, T.shots.ngozi2 + 0.3, T.shots.ngozi2 + 0.9)} w={ngozi.w} h={ngozi.h} />
      </>
    ),
  }
  const p = { shape, t }
  return (
    <AbsoluteFill style={{ backgroundColor: '#0c0d0f' }}>
      <div style={{ position: 'absolute', left: 0, top: 0, width: W, height: H, overflow: 'hidden', transformOrigin: '0 0', transform: `scale(${width / W})` }}>
        <Pictures shape={shape} t={t} inside={inside} />
        <Ask {...p} />
        {ready && <FormScene {...p} />}
        <CareCard {...p} />
        <PhoneNote {...p} />
        <People {...p} />
        <Close {...p} />
        <Clock {...p} />
        <Facts {...p} />
        <Captions {...p} />
        {/* In and out through black. */}
        <AbsoluteFill style={{ backgroundColor: '#000', opacity: Math.max(1 - tw(t, 0, 0.5), tw(t, T.end - 0.5, T.end - 0.05)) }} />
      </div>
      <Mix t={t} />
    </AbsoluteFill>
  )
}
