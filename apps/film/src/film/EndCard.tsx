// The close. The outline that was round the customer's ticket, and then her phone, shrinks into the
// frame of Assisa's mark; on the beat the mark lands solid; the light writes her name, underlines the promise, and
// finally spirals home into the mark.
import { C, SANS } from '../theme'
import { T, WORDS } from './clock'
import { frameAt, lockup } from './journey'
import { E, spring, tw } from './light'
import { INK } from './look'
import { useFilm, useT, useTone } from './setup'
import { Burst } from './Stage'
import { Mark } from './Tablet'
import { Rise } from './Words'

export default function EndCard() {
  const { L } = useFilm()
  const t = useT()
  const tn = useTone()
  if (t < T.phone[0] - 0.2) return null
  const e = L.end
  const l = lockup(L)
  const f = frameAt(L, t)
  const landed = t >= T.logo
  // The mark lands a little large and settles; it bumps again when the light comes home.
  const settle = spring(t, T.logo, 3.4, 0.55)
  const home = t >= T.land ? Math.exp(-(t - T.land) / 0.16) * Math.sin((t - T.land) * 20) : 0
  const scale = landed ? 1.1 - 0.1 * settle + 0.07 * home : 1
  const shine = tw(t, T.land, T.land + 0.5, E.io)
  const word = tw(t, T.word[0], T.word[1])
  const pill = spring(t, T.pill, 3.8, 0.62)
  const small = tw(t, T.pill + 0.25, T.pill + 0.7)
  return (
    <>
      <Burst at={T.logo} x={l.markX} y={l.markY} size={1100} />
      <Burst at={T.logo + 0.08} x={l.markX} y={l.markY} size={620} />
      <Burst at={T.land} x={l.markX} y={l.markY} size={520} />
      {!landed && (
        <svg width={L.W} height={L.H} viewBox={`0 0 ${L.W} ${L.H}`} style={{ position: 'absolute', left: 0, top: 0, opacity: tw(t, T.phone[0] - 0.2, T.phone[0]) }}>
          <rect x={f.cx - f.w / 2} y={f.cy - f.h / 2} width={f.w} height={f.h} rx={f.r} fill="none" stroke={tn.line} strokeWidth={4 + (e.border - 4) * f.mark} />
        </svg>
      )}
      {landed && (
        <div style={{ position: 'absolute', left: l.markX - e.mark / 2, top: l.markY - e.mark / 2, width: e.mark, height: e.mark, transform: `scale(${scale.toFixed(4)})`, borderRadius: e.mark * 0.22, overflow: 'hidden', boxShadow: tn.bright ? `0 30px 70px ${tn.shadow}` : 'none' }}>
          <Mark size={e.mark} glow={tn.bright ? 0 : Math.max(0, 1 - (t - T.logo) / 0.8) + Math.max(0, 1 - Math.abs(t - T.land - 0.1) / 0.4)} />
          {/* A shine crosses the mark as the light lands in it. */}
          {t >= T.land && shine < 1 && <div style={{ position: 'absolute', top: -20, bottom: -20, left: -90 + shine * (e.mark + 120), width: 60, transform: 'skewX(-20deg)', background: 'linear-gradient(90deg, rgba(255,255,255,0), rgba(255,255,255,0.55), rgba(255,255,255,0))' }} />}
        </div>
      )}
      {/* Her name, written left to right as the light runs under it. */}
      <div style={{ position: 'absolute', left: l.wordX, top: l.markY - 100, height: 200, width: (l.word + 14) * word, overflow: 'hidden' }}>
        <div style={{ fontFamily: SANS, fontSize: e.wordSize, fontWeight: 700, letterSpacing: '-0.02em', lineHeight: '200px', color: tn.text, whiteSpace: 'nowrap' }}>Assisa</div>
      </div>
      <Rise text={WORDS.tag[0]} at={T.tag1} y={e.tagY1} size={e.tagSize} />
      <Rise text={WORDS.tag[1]} at={T.tag2} y={e.tagY2} size={e.tagSize} keyWords />
      {t >= T.pill && (
        <div style={{ position: 'absolute', left: L.W / 2 - e.pillW / 2, top: e.pillY - e.pillH / 2, width: e.pillW, height: e.pillH, borderRadius: e.pillH / 2, display: 'grid', placeItems: 'center', background: tn.bright ? INK : C.lime, color: tn.bright ? C.lime : C.void, fontFamily: SANS, fontSize: 32, fontWeight: 700, transform: `scale(${(0.8 + 0.2 * pill).toFixed(4)})`, opacity: Math.min(1, pill * 2.5), boxShadow: tn.bright ? `0 20px 50px ${tn.shadow}` : '0 0 70px rgba(228,242,34,0.28)' }}>Try the demo</div>
      )}
      <div style={{ position: 'absolute', left: 0, width: L.W, top: e.pillY + 62, textAlign: 'center', fontFamily: SANS, fontSize: 25, color: tn.soft, opacity: small }}>Preparing its first pilot</div>
    </>
  )
}
