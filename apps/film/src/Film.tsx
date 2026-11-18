// "Say it": Assisa's film, made in code. One continuous take with no hard cuts, held together by one
// line that never stops moving: a pen that hesitates and scratches out a box, the outline of three
// screens of real hands, a voice, the pen that writes each answer as it is said, the tick, the route
// to the counter, and at the end Assisa's own mark. Every moment is in film/clock.ts; every frame is
// drawn from the frame number alone.
//
// The same scenes make every cut: `shape` (wide or tall), `look` (night, day or pop: film/look.ts)
// and `cut` (the whole film, or the teaser).
import { useEffect, useMemo, useState } from 'react'
import { AbsoluteFill, continueRender, delayRender, useCurrentFrame, useVideoConfig } from 'remotion'
import Desk from './film/Desk'
import EndCard from './film/EndCard'
import Screens from './film/Glass'
import LightLayer from './film/LightLayer'
import Mix from './film/Mix'
import Tablet from './film/Tablet'
import { FPS, T } from './film/clock'
import { buildJourney } from './film/journey'
import { markOf, TALL, WIDE } from './film/layout'
import { E, tw } from './film/light'
import { LOOKS, tone, type LookId } from './film/look'
import { formAt, paperFor } from './film/paper'
import { FilmContext, TEASER, WHOLE, type Setup } from './film/setup'
import { Backdrop, Burst, Camera, Finish, Halo } from './film/Stage'
import { Ask, Chips, Labels } from './film/Words'
import PaperSheet from './parts/PaperSheet'
import { lettering } from './theme'

export type FilmProps = { shape: 'wide' | 'tall'; look: LookId; cut: 'whole' | 'teaser' }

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

export default function Film({ shape, look: lookId, cut: cutId }: FilmProps) {
  const { width } = useVideoConfig()
  const L = shape === 'tall' ? TALL : WIDE
  const look = LOOKS[lookId]
  const cut = cutId === 'teaser' ? TEASER : WHOLE
  const t = cut.time(useCurrentFrame() / FPS)
  const ready = useLettering()
  const journey = useMemo(() => (ready ? buildJourney(L) : null), [ready, L])
  const setup = useMemo<Setup>(() => ({ L, look, cut, light: journey?.light ?? null }), [L, look, cut, journey])
  const mark = markOf(L)
  const bright = tone(look, t).bright
  // A soft ring of light behind the paper while it is being filled, and behind the close.
  const filling = tw(t, T.lift, T.lift + 0.8, E.out) * (1 - tw(t, T.desk - 0.2, T.desk + 0.4))
  const closing = tw(t, T.logo, T.logo + 0.6, E.out)
  return (
    <FilmContext.Provider value={setup}>
      <AbsoluteFill style={{ backgroundColor: look.id === 'day' ? look.stage : '#08090a' }}>
        <div style={{ position: 'absolute', left: 0, top: 0, width: L.W, height: L.H, overflow: 'hidden', transformOrigin: '0 0', transform: `scale(${width / L.W})` }}>
          <Backdrop />
          <Camera>
            <Halo x={L.halo.fill[0]} y={L.halo.fill[1]} size={L.halo.fill[2]} opacity={0.5 * filling} />
            <Halo x={L.halo.close[0]} y={L.halo.close[1]} size={L.halo.close[2]} opacity={0.42 * closing} />
            <Burst at={T.lift} x={mark.x} y={mark.y} size={1300} />
            <AbsoluteFill>
              {/* On a bright stage the sheet throws a shadow, so white paper reads on white. */}
              <PaperSheet form={formAt(t)} pose={paperFor(L).paperAt(t)} shadow={bright ? 1 : 0} />
            </AbsoluteFill>
            <Screens />
            <Labels />
            <Ask />
            <Tablet />
            <Chips />
            <Desk />
            <EndCard />
            {journey && <LightLayer traces={journey.traces} />}
          </Camera>
          <Finish />
        </div>
        <Mix />
      </AbsoluteFill>
    </FilmContext.Provider>
  )
}
