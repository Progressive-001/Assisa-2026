// The film's words: headlines that rise out of a mask and leave upwards, and the glass chips that
// hold what the customer says. Few words, large, readable on a phone; headlines carry no full stop.
import { useCurrentFrame } from 'remotion'
import { C, SANS } from '../theme'
import { FPS, T, W, WORDS, type Answer, type SaidId } from './clock'
import { chipBox, GEO } from './journey'
import { E, spring, tw } from './light'

/** A line of words, centred on (x, y), rising in at `at` and leaving at `out`. */
export function Rise({ text, at, out, x = W / 2, y, size, weight = 600, color = C.white }: { text: string; at: number; out?: number; x?: number; y: number; size: number; weight?: number; color?: string }) {
  const t = useCurrentFrame() / FPS
  if (t < at || (out !== undefined && t > out + 0.26)) return null
  const up = tw(t, at, at + 0.5, E.out)
  const off = out === undefined ? 0 : tw(t, out, out + 0.24, E.in)
  const box = size * 1.3
  return (
    <div style={{ position: 'absolute', left: x - W / 2, top: y - box / 2, width: W, height: box, overflow: 'hidden', textAlign: 'center' }}>
      <div style={{ fontFamily: SANS, fontSize: size, fontWeight: weight, lineHeight: `${box}px`, letterSpacing: size > 60 ? '-0.028em' : '-0.02em', color, whiteSpace: 'nowrap', transform: `translateY(${((1 - up) * 112 - off * 112).toFixed(2)}%)` }}>{text}</div>
    </div>
  )
}

/** What the people at the counter say, under the screens of real hands. */
export function Labels() {
  const g = GEO.label
  return (
    <>
      {WORDS.screens.map((text, i) => (
        <Rise key={text} text={text} at={T.screens[i] + 0.05} out={(i < 2 ? T.screens[i + 1] : T.out) - 0.22} y={g.y} size={g.size} />
      ))}
    </>
  )
}

/** The question the film turns on. "just say it?" is in Assisa's lime. */
export function Ask() {
  const g = GEO.ask
  return (
    <>
      <Rise text={WORDS.ask[0]} at={T.ask1} out={T.gather[0] - 0.05} y={g.y1} size={g.size} />
      <Rise text={WORDS.ask[1]} at={T.ask2} out={T.gather[0]} y={g.y2} size={g.size} color={C.lime} />
    </>
  )
}

/** A customer's answer, in their own words: a glass chip that pops up, and leaves once it is on the form. */
export function Chip({ id, a }: { id: SaidId; a: Answer }) {
  const t = useCurrentFrame() / FPS
  if (t < a.pop || t > a.gone + 0.32) return null
  const b = chipBox(id)
  const c = GEO.chip
  const pop = spring(t, a.pop, 4.2, 0.62)
  const gone = tw(t, a.gone, a.gone + 0.3, E.in)
  // While the words are being said, the customer's picture rings with sound.
  const saying = tw(t, a.pop, a.pop + 0.15) * (1 - tw(t, a.run[1], a.run[1] + 0.25))
  return (
    <div
      style={{
        position: 'absolute',
        left: b.left,
        top: b.top,
        width: b.w,
        height: b.h,
        boxSizing: 'border-box',
        padding: `0 ${c.pad}px`,
        display: 'flex',
        alignItems: 'center',
        gap: c.gap,
        borderRadius: Math.min(46, b.h / 2),
        background: 'linear-gradient(160deg, rgba(255,255,255,0.13), rgba(255,255,255,0.05))',
        boxShadow: 'inset 0 0 0 1.5px rgba(255,255,255,0.2), 0 30px 70px rgba(0,0,0,0.5)',
        transformOrigin: '0% 100%',
        transform: `translateY(${(-16 * gone).toFixed(2)}px) scale(${(0.8 + 0.2 * pop).toFixed(4)})`,
        opacity: Math.min(1, pop * 2.2) * (1 - gone),
      }}
    >
      <span style={{ position: 'relative', flex: 'none', width: c.face, height: c.face, borderRadius: '50%', background: '#d0d6e0', display: 'grid', placeItems: 'center', boxShadow: `0 0 0 ${(4 + 5 * Math.abs(Math.sin(t * 13)) * saying).toFixed(1)}px rgba(228,242,34,${(0.55 * saying).toFixed(2)})` }}>
        <svg width={34} height={34} viewBox="0 0 24 24" fill="#23252a">
          <circle cx="12" cy="8.2" r="4.2" />
          <path d="M3.6 21c.5-4.6 3.9-7.2 8.4-7.2s7.9 2.6 8.4 7.2z" />
        </svg>
      </span>
      <span style={{ width: b.text + 10, fontFamily: SANS, fontSize: c.size, fontWeight: 500, lineHeight: 1.28, color: C.white, whiteSpace: b.lines > 1 ? 'normal' : 'nowrap' }}>“{WORDS.said[id]}”</span>
    </div>
  )
}

export function Chips() {
  return (
    <>
      <Chip id="name" a={T.sayName} />
      <Chip id="account" a={T.sayAccount} />
      <Chip id="story" a={T.sayStory} />
      <Chip id="yes" a={T.sayYes} />
    </>
  )
}
