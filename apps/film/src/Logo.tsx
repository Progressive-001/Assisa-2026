// Assisa's logo animation: a voice becomes her mark. A line of lime light trembles like someone
// speaking, gathers, and draws the frame of the mark; the A lands in it; her name is written beside
// it; then the promise, "You talk / We take it down". Five and a half seconds, ending on a held frame,
// for the start or the end of anything. The same drawing fits a wide, a square and a tall frame.
import { useEffect, useMemo, useState } from 'react'
import { AbsoluteFill, Audio, continueRender, delayRender, getStaticFiles, Sequence, staticFile, useCurrentFrame, useVideoConfig } from 'remotion'
import { E, spring, tw } from './film/light'
import { C, lettering, MONO, SANS } from './theme'

const FPS = 30
export const LOGO_FRAMES = 165

/** The moments, in seconds. */
const AT = { voice: 0.15, gather: 0.8, drawn: 1.5, letter: 1.42, slide: [1.75, 2.4] as const, name: [1.9, 2.55] as const, say: 2.75, dont: 3.2, under: [3.45, 3.95] as const }
const M = 220 // the mark
const GAP = 46
const NAME = 200 // the size of her name

const SOUNDS: [number, string, number][] = [
  [AT.voice, 'glimmer.wav', 0.22],
  [AT.gather - 0.1, 'swish-thin.wav', 0.25],
  [AT.letter, 'impact-soft.wav', 0.5],
  [AT.name[0], 'whoosh-soft.wav', 0.22],
  [AT.say, 'pop.wav', 0.3],
  [AT.dont, 'pop.wav', 0.34],
  [AT.under[1] - 0.1, 'chime.wav', 0.32],
]

/** Inter has arrived, and with it the true width of her name. */
function useNameWidth(): number | null {
  const [width, setWidth] = useState<number | null>(null)
  const [waiting] = useState(() => delayRender('Inter, to measure the name'))
  useEffect(() => {
    void lettering().finally(() => {
      const g = document.createElement('canvas').getContext('2d')
      let w = NAME * 3.13
      if (g) {
        g.font = `700 ${NAME}px ${SANS}`
        w = g.measureText('Assisa').width - 0.02 * NAME * 6
      }
      setWidth(w)
      continueRender(waiting)
    })
  }, [waiting])
  return width
}

/** A voice: a line that trembles, still at both ends, and settles as it gathers. */
function voice(t: number, width: number): string {
  const calm = 1 - tw(t, AT.gather - 0.2, AT.gather + 0.35)
  const n = 60
  let d = ''
  for (let i = 0; i <= n; i++) {
    const p = i / n
    const x = (p - 0.5) * width
    const y = Math.sin(p * Math.PI) * calm * (46 * Math.sin(p * 13 - t * 12) + 26 * Math.sin(p * 29 + t * 8) + 14 * Math.sin(p * 47 - t * 15))
    d += `${i ? 'L' : 'M'} ${x.toFixed(1)} ${y.toFixed(1)} `
  }
  return d
}

export default function Logo() {
  const { width, height } = useVideoConfig()
  const t = useCurrentFrame() / FPS
  const nameWidth = useNameWidth()
  const files = getStaticFiles()
  // The lockup is drawn for a wide frame and scaled to fit a narrower one.
  const k = Math.min(1, width / 1250)
  const w = nameWidth ?? NAME * 3.13
  const lockup = M + GAP + w
  const slide = tw(t, AT.slide[0], AT.slide[1], E.inOut)
  const markX = (-lockup / 2 + M / 2) * slide
  const cy = -84
  // The line gathers into the mark: it shortens towards the centre as the frame is drawn.
  const gather = tw(t, AT.gather, AT.drawn - 0.1, E.inOut)
  const line = useMemo(() => voice(t, 820), [t])
  const drawn = tw(t, AT.gather, AT.drawn, E.inOut)
  const letter = spring(t, AT.letter, 3.6, 0.55)
  const flash = Math.max(0, 1 - (t - AT.letter) / 0.9) * (t >= AT.letter ? 1 : 0)
  const name = tw(t, AT.name[0], AT.name[1], E.out)
  const under = tw(t, AT.under[0], AT.under[1], E.out)
  const r = M * 0.22
  const stroke = M * 0.066
  const tag = (text: string, at: number, y: number, color: string, weight: number) => {
    const p = tw(t, at, at + 0.55, E.out)
    return (
      <div style={{ position: 'absolute', left: -700, width: 1400, top: y, height: 118, overflow: 'hidden', textAlign: 'center' }}>
        <div style={{ fontFamily: SANS, fontSize: 88, fontWeight: weight, letterSpacing: '-0.02em', lineHeight: '118px', color, transform: `translateY(${((1 - p) * 105).toFixed(1)}%)` }}>{text}</div>
      </div>
    )
  }
  return (
    <AbsoluteFill style={{ backgroundColor: C.void }}>
      {/* A soft light behind the mark, brightest as the A lands. */}
      <AbsoluteFill style={{ background: `radial-gradient(${60 * k}% ${70 * k}% at 50% ${height > width ? 46 : 44}%, rgba(228, 242, 34, ${(0.05 + 0.1 * flash).toFixed(3)}), rgba(228, 242, 34, 0) 70%)` }} />
      <div style={{ position: 'absolute', left: width / 2, top: height / 2, width: 0, height: 0, transform: `scale(${k.toFixed(4)})` }}>
        {/* The voice. */}
        {t < AT.drawn + 0.1 && (
          <svg width={900} height={300} viewBox="-450 -150 900 300" style={{ position: 'absolute', left: -450, top: cy - 150, overflow: 'visible', opacity: tw(t, AT.voice, AT.voice + 0.3) * (1 - tw(t, AT.gather + 0.05, AT.gather + 0.4)), transform: `scaleX(${(1 - 0.74 * gather).toFixed(4)})` }}>
            <path d={line} fill="none" stroke={C.lime} strokeWidth={7} strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
        {/* Her mark: the frame is drawn by the line, then the A lands in it. */}
        <svg width={M + 80} height={M + 80} viewBox={`${-M / 2 - 40} ${-M / 2 - 40} ${M + 80} ${M + 80}`} style={{ position: 'absolute', left: markX - M / 2 - 40, top: cy - M / 2 - 40, overflow: 'visible', filter: `drop-shadow(0 0 ${(26 + 60 * flash).toFixed(0)}px rgba(228, 242, 34, ${(0.16 + 0.42 * flash).toFixed(2)}))` }}>
          <rect x={-M / 2} y={-M / 2} width={M} height={M} rx={r} fill={C.void} opacity={drawn} />
          <rect x={-M / 2 + stroke / 2} y={-M / 2 + stroke / 2} width={M - stroke} height={M - stroke} rx={r - stroke / 2} fill="none" stroke={C.lime} strokeWidth={stroke} strokeLinecap="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - drawn} />
          <text x={0} y={M * 0.185} textAnchor="middle" fontFamily={MONO} fontSize={M * 0.52} fontWeight={500} fill={C.lime} opacity={Math.min(1, letter * 2.5)} transform={`scale(${(0.6 + 0.4 * letter).toFixed(4)})`}>
            A
          </text>
        </svg>
        {/* Her name, written from left to right. */}
        <div style={{ position: 'absolute', left: markX + M / 2 + GAP, top: cy - NAME * 0.62, height: NAME * 1.24, width: w + 20, clipPath: `inset(0 ${((1 - name) * 100).toFixed(2)}% 0 0)` }}>
          <div style={{ fontFamily: SANS, fontSize: NAME, fontWeight: 700, letterSpacing: '-0.02em', lineHeight: `${NAME * 1.24}px`, color: C.white, whiteSpace: 'nowrap' }}>Assisa</div>
        </div>
        {/* The promise. */}
        {tag('You talk', AT.say, cy + 160, C.white, 600)}
        {tag('We take it down', AT.dont, cy + 268, C.lime, 700)}
        <div style={{ position: 'absolute', left: -150 * under, width: 300 * under, top: cy + 402, height: 6, borderRadius: 3, background: C.lime, opacity: 0.9 }} />
      </div>
      {SOUNDS.map(([at, name, gain]) =>
        files.some((f) => f.name === `audio/sfx/${name}`) ? (
          <Sequence key={`${at}-${name}`} from={Math.round(at * FPS)} layout="none">
            <Audio src={staticFile(`audio/sfx/${name}`)} volume={gain} />
          </Sequence>
        ) : null,
      )}
    </AbsoluteFill>
  )
}
