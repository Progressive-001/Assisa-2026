// Assisa, on the kiosk tablet: her mark, her voice (the bars move with her real recording), the line
// she is saying, and whose turn it is. The tablet forms around the point of light that the voice
// line gathered into, and (in the wide film) turns a little towards the paper.
import { C, MONO, SANS } from '../theme'
import { lineAt, T, voiceLevel, WORDS, type AssisaId } from './clock'
import { markOf } from './layout'
import { E, spring, tw } from './light'
import { useFilm, useT, useTone } from './setup'

/** Assisa's mark, as in the app: a lime frame, and her "A". */
export function Mark({ size, glow = 0 }: { size: number; glow?: number }) {
  return (
    <span
      style={{
        display: 'grid',
        placeItems: 'center',
        width: size,
        height: size,
        boxSizing: 'border-box',
        borderRadius: size * 0.22,
        border: `${Math.max(3, size * 0.066)}px solid ${C.lime}`,
        background: C.void,
        color: C.lime,
        fontFamily: MONO,
        fontSize: size * 0.52,
        fontWeight: 500,
        lineHeight: 1,
        boxShadow: `0 0 ${(30 + 50 * glow).toFixed(0)}px rgba(228,242,34,${(0.12 + 0.4 * glow).toFixed(2)})`,
      }}
    >
      A
    </span>
  )
}

export default function Tablet() {
  const { L } = useFilm()
  const t = useT()
  const tn = useTone()
  if (t < T.lift - 0.06 || t > T.checked + 0.6) return null
  const g = L.tablet
  const m = markOf(L)
  const up = spring(t, T.lift - 0.04, 2.7, 0.74)
  const off = tw(t, T.checked + 0.1, T.checked + 0.55, E.in)
  const line = lineAt(t)
  const level = voiceLevel(t)
  const speaking = !!line && t >= line.from && t < line.to + 0.08
  // Her words rise in as she begins, and soften once she has said them.
  const shown = line ? tw(t, line.from - 0.02, line.from + 0.28, E.out) : 0
  // It leaves the way it faces: to the left in the wide film, up and away on a phone.
  const away = L.id === 'wide' ? `${(-280 * off).toFixed(1)}px, ${((1 - up) * 150).toFixed(1)}px` : `0px, ${((1 - up) * 150 - 240 * off).toFixed(1)}px`
  return (
    <div
      style={{
        position: 'absolute',
        left: g.left,
        top: g.top,
        width: g.width,
        transformOrigin: `${m.x - g.left}px ${m.y - g.top}px`,
        transform: `translate(${away}) perspective(2200px) rotateY(${(g.turn + 26 * off * (L.id === 'wide' ? 1 : 0)).toFixed(2)}deg) rotateX(${((1 - up) * 24 + 1.5).toFixed(2)}deg)`,
        opacity: Math.min(1, up * 1.8) * (1 - off),
        fontFamily: SANS,
      }}
    >
      <div style={{ borderRadius: 48, padding: 18, background: 'linear-gradient(155deg, #2e3035 0%, #131416 38%, #0a0b0c 100%)', boxShadow: tn.bright ? `0 60px 120px ${tn.shadow}, 0 12px 30px ${tn.shadow}, inset 0 0 0 1.5px rgba(255,255,255,0.14)` : `0 60px 130px rgba(0,0,0,0.72), inset 0 0 0 1.5px rgba(255,255,255,0.14), 0 0 120px rgba(228,242,34,${(0.05 + 0.12 * level).toFixed(3)})` }}>
        <div style={{ borderRadius: 32, padding: 34, minHeight: 404, boxSizing: 'border-box', background: 'radial-gradient(520px circle at 66px 66px, rgba(228,242,34,0.10), rgba(228,242,34,0) 70%), #0c0d0e', boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.06)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 22, height: 64 }}>
            <Mark size={g.mark} glow={level} />
            {/* Her voice: sixteen bars that follow how loud she really is. */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, height: 64 }}>
              {Array.from({ length: 16 }, (_, i) => {
                const shape = 0.4 + 0.6 * Math.abs(Math.sin(i * 1.7 + t * 11.5) * Math.cos(i * 0.6 - t * 5.2))
                const tall = speaking ? 8 + 52 * level * shape : 6 + 3 * Math.sin(t * 2.2 + i * 0.5)
                return <i key={i} style={{ display: 'block', width: 7, height: tall, borderRadius: 4, background: speaking ? C.lime : '#3a3d43' }} />
              })}
            </div>
            <span style={{ marginLeft: 'auto', fontFamily: MONO, fontSize: 18, letterSpacing: 2.5, color: C.fog }}>ASSISA</span>
          </div>
          <p style={{ margin: '34px 0 0', minHeight: 172, fontSize: 46, fontWeight: 600, lineHeight: 1.2, letterSpacing: '-0.02em', color: C.white, opacity: shown * (speaking ? 1 : 0.62), transform: `translateY(${((1 - shown) * 18).toFixed(1)}px)` }}>{line ? WORDS.tablet[line.id as AssisaId] : ''}</p>
          {/* Whose turn it is. */}
          <div style={{ marginTop: 22, height: 64, borderRadius: 32, display: 'flex', alignItems: 'center', gap: 14, padding: '0 24px', background: 'rgba(255,255,255,0.05)', boxShadow: `inset 0 0 0 1.5px ${speaking ? 'rgba(255,255,255,0.1)' : 'rgba(228,242,34,0.5)'}`, color: speaking ? C.fog : C.lime, fontSize: 24, fontWeight: 500 }}>
            <span style={{ width: 12, height: 12, borderRadius: '50%', background: speaking ? C.fog : C.lime, opacity: speaking ? 1 : 0.55 + 0.45 * Math.abs(Math.sin(t * 4)) }} />
            {speaking ? 'Assisa is speaking' : 'Listening'}
          </div>
        </div>
      </div>
      {/* The stand. */}
      <div style={{ width: 150, height: 74, margin: '0 auto', background: 'linear-gradient(#1c1d20, #0c0d0e)', clipPath: 'polygon(28% 0, 72% 0, 100% 100%, 0 100%)' }} />
    </div>
  )
}
