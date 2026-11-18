// "Say it": Assisa's film, made in code. One continuous take with no hard cuts, held together by one
// line of lime light that never stops moving: a pen that hesitates and scratches out a box, the
// outline of three screens of real hands, a voice, the pen that writes each answer as it is said,
// the tick, the route to the counter, and at the end Assisa's own mark. Every moment is in
// film/clock.ts; every frame is drawn from the frame number alone.
import { useEffect, useMemo, useState } from 'react'
import { AbsoluteFill, continueRender, delayRender, useCurrentFrame, useVideoConfig } from 'remotion'
import Desk from './film/Desk'
import EndCard from './film/EndCard'
import Screens from './film/Glass'
import LightLayer from './film/LightLayer'
import Mix from './film/Mix'
import Tablet from './film/Tablet'
import { FPS, H, T, W } from './film/clock'
import { buildJourney, lockup } from './film/journey'
import { E, tw } from './film/light'
import { formAt, paperAt } from './film/paper'
import { Backdrop, Burst, Camera, Finish, Halo } from './film/Stage'
import { Ask, Chips, Labels } from './film/Words'
import PaperSheet from './parts/PaperSheet'
import { C, lettering } from './theme'

/** Inter has arrived (the light's path is measured from the real width of the words). */
function useLettering(): boolean {
  const [ready, setReady] = useState(false)
  const [waiting] = useState(() => delayRender('Inter, to measure the film’s words'))
  useEffect(() => {
    void lettering().finally(() => {
      setReady(true)
      continueRender(waiting)
    })
  }, [waiting])
  return ready
}

export default function Film() {
  const t = useCurrentFrame() / FPS
  const { width } = useVideoConfig()
  const ready = useLettering()
  const journey = useMemo(() => (ready ? buildJourney() : null), [ready])
  const mark = lockup()
  // A soft ring of light behind the paper while it is being filled, and behind the mark at the close.
  const filling = tw(t, T.lift, T.lift + 0.8, E.out) * (1 - tw(t, T.desk - 0.2, T.desk + 0.4))
  const closing = tw(t, T.logo, T.logo + 0.6, E.out)
  return (
    <AbsoluteFill style={{ backgroundColor: C.void }}>
      <div style={{ position: 'absolute', left: 0, top: 0, width: W, height: H, overflow: 'hidden', transformOrigin: '0 0', transform: `scale(${width / W})` }}>
        <Backdrop />
        <Camera>
          <Halo x={1300} y={520} size={1050} opacity={0.5 * filling} />
          <Halo x={960} y={mark.markY + 150} size={1150} opacity={0.42 * closing} />
          <Burst at={T.lift} x={234} y={274} size={1300} />
          <AbsoluteFill>
            <PaperSheet form={formAt(t)} pose={paperAt(t)} />
          </AbsoluteFill>
          <Screens />
          <Labels />
          <Ask />
          <Tablet />
          <Chips />
          <Desk />
          <EndCard />
          {journey && <LightLayer light={journey.light} traces={journey.traces} />}
        </Camera>
        <Finish />
      </div>
      <Mix />
    </AbsoluteFill>
  )
}
