// The film's words: headlines that rise out of a mask and leave upwards, and the chips that hold
// what the customer says. Few words, large, readable on a phone; headlines carry no full stop.
import { C, SANS } from '../theme'
import { NARRATION, SCRIPT, T, WORDS, type Answer, type NarratorId, type SaidId } from './clock'
import { chipBox, textWidth } from './journey'
import { E, spring, tw } from './light'
import { INK } from './look'
import { useFilm, useT, useTone } from './setup'

/**
 * A line of words, centred on (x, y), rising in at `at` and leaving at `out`. `key`: the words that
 * matter. On a dark stage they are lime; on a bright one they sit on a marker (lime by day, black
 * on the lime stage).
 */
export function Rise({ text, at, out, x, y, size, weight = 600, keyWords = false }: { text: string; at: number; out?: number; x?: number; y: number; size: number; weight?: number; keyWords?: boolean }) {
  const { L, look } = useFilm()
  const t = useT()
  const tn = useTone()
  if (t < at || (out !== undefined && t > out + 0.26)) return null
  const up = tw(t, at, at + 0.5, E.out)
  const off = out === undefined ? 0 : tw(t, out, out + 0.24, E.in)
  const box = size * 1.3
  const tracking = size > 60 ? -0.028 : -0.02
  const marked = keyWords && tn.bright
  const wide = marked ? textWidth(text, size, weight, tracking) + size * 0.36 : 0
  const colour = !keyWords ? tn.text : !tn.bright ? C.lime : look.id === 'pop' ? C.lime : INK
  return (
    <div style={{ position: 'absolute', left: (x ?? L.W / 2) - L.W / 2, top: y - box / 2, width: L.W, height: box, overflow: 'hidden', textAlign: 'center' }}>
      {marked && (
        <div style={{ position: 'absolute', left: L.W / 2 - wide / 2, top: box * 0.1, width: wide, height: box * 0.86, borderRadius: size * 0.08, background: look.id === 'pop' ? INK : C.lime, transformOrigin: '0 50%', transform: `scaleX(${tw(t, at + 0.05, at + 0.45, E.out).toFixed(4)})`, opacity: 1 - off }} />
      )}
      <div style={{ position: 'relative', fontFamily: SANS, fontSize: size, fontWeight: weight, lineHeight: `${box}px`, letterSpacing: `${tracking}em`, color: colour, whiteSpace: 'nowrap', transform: `translateY(${((1 - up) * 112 - off * 112).toFixed(2)}%)` }}>{text}</div>
    </div>
  )
}

/** What the people at the counter say, under the screens of real hands. */
export function Labels() {
  const { L } = useFilm()
  return (
    <>
      {WORDS.screens.map((text, i) => (
        <Rise key={text} text={text} at={T.screens[i] + 0.05} out={(i < 2 ? T.screens[i + 1] : T.out) - 0.22} y={L.label.y} size={L.label.size} />
      ))}
    </>
  )
}

/** The question the film turns on. */
export function Ask() {
  const { L } = useFilm()
  const g = L.ask
  return (
    <>
      <Rise text={WORDS.ask[0]} at={T.ask1} out={T.gather[0] - 0.05} y={g.y1} size={g.size} />
      <Rise text={WORDS.ask[1]} at={T.ask2} out={T.gather[0]} y={g.y2} size={g.size} keyWords />
    </>
  )
}

/** A customer's answer, in their own words: a chip that pops up, and leaves once it is on the form. */
export function Chip({ id, a }: { id: SaidId; a: Answer }) {
  const { L } = useFilm()
  const t = useT()
  const tn = useTone()
  if (t < a.pop || t > a.gone + 0.32) return null
  const b = chipBox(L, id)
  const c = L.chip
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
        // Dark glass at night (it must read over the paper too); a white slab with a shadow by day.
        background: tn.bright ? '#ffffff' : 'linear-gradient(160deg, rgba(48,51,58,0.94), rgba(26,28,32,0.94))',
        boxShadow: tn.bright ? `inset 0 0 0 1.5px rgba(15,25,50,0.08), 0 26px 60px ${tn.shadow}` : 'inset 0 0 0 1.5px rgba(255,255,255,0.2), 0 30px 70px rgba(0,0,0,0.5)',
        transformOrigin: '0% 100%',
        transform: `translateY(${(-16 * gone).toFixed(2)}px) scale(${(0.8 + 0.2 * pop).toFixed(4)})`,
        opacity: Math.min(1, pop * 2.2) * (1 - gone),
      }}
    >
      <span style={{ position: 'relative', flex: 'none', width: c.face, height: c.face, borderRadius: '50%', background: tn.bright ? '#23252a' : '#d0d6e0', display: 'grid', placeItems: 'center', boxShadow: `0 0 0 ${(4 + 5 * Math.abs(Math.sin(t * 13)) * saying).toFixed(1)}px rgba(${tn.bright ? '27,47,120' : '228,242,34'},${(0.55 * saying).toFixed(2)})` }}>
        <svg width={34} height={34} viewBox="0 0 24 24" fill={tn.bright ? '#e5e5e6' : '#23252a'}>
          <circle cx="12" cy="8.2" r="4.2" />
          <path d="M3.6 21c.5-4.6 3.9-7.2 8.4-7.2s7.9 2.6 8.4 7.2z" />
        </svg>
      </span>
      <span style={{ width: b.text + 10, fontFamily: SANS, fontSize: c.size, fontWeight: 500, lineHeight: 1.28, color: tn.text, whiteSpace: b.lines > 1 ? 'normal' : 'nowrap' }}>“{WORDS.said[id]}”</span>
    </div>
  )
}

export function Chips() {
  return (
    <>
      <Chip id="story" a={T.sayStory} />
      <Chip id="yes" a={T.sayYes} />
    </>
  )
}

/**
 * The narrator's words, on screen as they are said: most people watch without sound, and the film
 * must tell its story either way. A dark backing, so they read over the paper too.
 */
export function Captions() {
  const { L } = useFilm()
  const t = useT()
  const line = NARRATION.find((l) => t >= l.from - 0.08 && t < l.to + 0.3)
  if (!line) return null
  const on = tw(t, line.from - 0.08, line.from + 0.1) * (1 - tw(t, line.to + 0.12, line.to + 0.3))
  return (
    <div style={{ position: 'absolute', left: 0, width: L.W, top: L.caption.y - L.caption.size * 1.5, height: L.caption.size * 3, display: 'grid', placeItems: 'center', opacity: on }}>
      <span style={{ maxWidth: L.W - 180, padding: `${Math.round(L.caption.size * 0.3)}px ${Math.round(L.caption.size * 0.7)}px`, borderRadius: L.caption.size * 0.5, background: 'rgba(8, 9, 10, 0.66)', fontFamily: SANS, fontSize: L.caption.size, fontWeight: 500, lineHeight: 1.25, letterSpacing: '-0.01em', color: C.white, textAlign: 'center' }}>{SCRIPT[line.id as NarratorId]}</span>
    </div>
  )
}
