// Assisa's own screen, as the app draws it. In a picture it is fitted to the four corners of the
// tablet's glass (`OnTablet`), so what the viewer sees on the tablet is the product; in the form
// scene it stands by itself as a card.
import { Mark } from '../film/Tablet'
import { C, MONO, SANS } from '../theme'

export const SCREEN_W = 800
export const SCREEN_H = 600

/** The bars beside her name: they follow her real voice while she speaks, and idle while she listens. */
function Bars({ level, t }: { level: number; t: number }) {
  return (
    <div style={{ display: 'flex', gap: 6, alignItems: 'center', height: 48 }}>
      {Array.from({ length: 26 }, (_, i) => {
        const idle = 0.12 + 0.08 * Math.sin(t * 2.2 + i * 0.7)
        const live = level * (0.45 + 0.55 * Math.abs(Math.sin(i * 1.7 + t * 9)))
        const h = 8 + 40 * Math.max(idle, live)
        return <i key={i} style={{ width: 10, height: h, borderRadius: 5, background: C.lime, opacity: 0.55 + 0.45 * Math.max(idle * 2, live) }} />
      })}
    </div>
  )
}

export function Screen({ words, level, t, status = 'Listening', sub = 'Say it in your own words' }: { words: string; level: number; t: number; status?: string; sub?: string }) {
  return (
    <div style={{ position: 'absolute', left: 0, top: 0, width: SCREEN_W, height: SCREEN_H, overflow: 'hidden', background: 'linear-gradient(160deg, #17191d, #0a0b0c)', fontFamily: SANS }}>
      <div style={{ position: 'absolute', left: 44, top: 40 }}>
        <Mark size={76} glow={level} />
      </div>
      <div style={{ position: 'absolute', left: 140, top: 38, fontFamily: MONO, fontSize: 20, fontWeight: 700, letterSpacing: '0.2em', color: C.fog }}>ASSISA</div>
      <div style={{ position: 'absolute', left: 140, top: 68 }}>
        <Bars level={level} t={t} />
      </div>
      <div style={{ position: 'absolute', left: 44, top: 200, fontSize: words.length > 14 ? Math.floor(712 / (words.length * 0.54)) : 92, fontWeight: 700, letterSpacing: '-0.03em', color: C.white, whiteSpace: 'nowrap' }}>{words}</div>
      <div style={{ position: 'absolute', left: 44, top: 330, fontSize: 34, color: C.fog }}>{sub}</div>
      <div style={{ position: 'absolute', left: 44, right: 44, bottom: 44, height: 84, borderRadius: 42, boxShadow: 'inset 0 0 0 3px rgba(228,242,34,0.6)', display: 'flex', alignItems: 'center', gap: 16, padding: '0 34px', fontSize: 32, fontWeight: 600, color: C.lime }}>
        <span style={{ width: 16, height: 16, borderRadius: 8, background: C.lime, opacity: 0.6 + 0.4 * Math.sin(t * 5) }} />
        {status}
      </div>
    </div>
  )
}

// ── Fitting a flat rectangle to four corners: a perspective transform, as a CSS matrix3d.
type M3 = number[]
const adj = (m: M3): M3 => [m[4] * m[8] - m[5] * m[7], m[2] * m[7] - m[1] * m[8], m[1] * m[5] - m[2] * m[4], m[5] * m[6] - m[3] * m[8], m[0] * m[8] - m[2] * m[6], m[2] * m[3] - m[0] * m[5], m[3] * m[7] - m[4] * m[6], m[1] * m[6] - m[0] * m[7], m[0] * m[4] - m[1] * m[3]]
const mul = (a: M3, b: M3): M3 => {
  const c: M3 = Array(9)
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) c[3 * i + j] = a[3 * i] * b[j] + a[3 * i + 1] * b[3 + j] + a[3 * i + 2] * b[6 + j]
  return c
}
const apply = (m: M3, v: number[]) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]]
function basis(p: number[][]): M3 {
  const m = [p[0][0], p[1][0], p[2][0], p[0][1], p[1][1], p[2][1], 1, 1, 1]
  const v = apply(adj(m), [p[3][0], p[3][1], 1])
  return mul(m, [v[0], 0, 0, 0, v[1], 0, 0, 0, v[2]])
}
/** `quad`: top-left, top-right, bottom-right, bottom-left. */
function fit(w: number, h: number, quad: number[][]): string {
  const from = [[0, 0], [w, 0], [0, h], [w, h]]
  const to = [quad[0], quad[1], quad[3], quad[2]]
  const raw = mul(basis(to), adj(basis(from)))
  const t = raw.map((x) => x / raw[8])
  return `matrix3d(${[t[0], t[3], 0, t[6], t[1], t[4], 0, t[7], 0, 0, 1, 0, t[2], t[5], 0, t[8]].map((x) => +x.toFixed(8)).join(',')})`
}

/** The screen, on the tablet in a picture: a little soft, with the room's light across the glass. */
export function OnTablet({ quad, opacity = 1, ...screen }: { quad: number[][]; opacity?: number } & Parameters<typeof Screen>[0]) {
  return (
    <div style={{ position: 'absolute', left: 0, top: 0, width: SCREEN_W, height: SCREEN_H, transformOrigin: '0 0', transform: fit(SCREEN_W, SCREEN_H, quad), opacity, filter: 'blur(0.4px)' }}>
      <Screen {...screen} />
      <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(115deg, rgba(255,255,255,0.13) 0%, rgba(255,255,255,0) 38%, rgba(255,255,255,0) 70%, rgba(255,255,255,0.06) 100%)' }} />
    </div>
  )
}

/** The line of someone's voice, from their microphone to the tablet, in the picture's own pixels. */
export function VoiceLine({ from, to, t, on, w, h }: { from: [number, number]; to: [number, number]; t: number; on: number; w: number; h: number }) {
  if (on <= 0.01) return null
  const n = 40
  const pts = Array.from({ length: n + 1 }, (_, i) => {
    const p = i / n
    const x = from[0] + (to[0] - from[0]) * p
    const y = from[1] + (to[1] - from[1]) * p
    // Still at both ends, alive in the middle.
    const swing = Math.sin(p * Math.PI) * (16 * Math.sin(p * 14 - t * 11) + 9 * Math.sin(p * 31 + t * 7))
    return `${i ? 'L' : 'M'} ${x.toFixed(1)} ${(y + swing).toFixed(1)}`
  }).join(' ')
  const total = Math.hypot(to[0] - from[0], to[1] - from[1]) * 1.5
  return (
    <svg viewBox={`0 0 ${w} ${h}`} style={{ position: 'absolute', left: 0, top: 0, width: w, height: h, overflow: 'visible' }}>
      <path d={pts} fill="none" stroke="#15171a" strokeWidth={9} strokeLinecap="round" strokeLinejoin="round" opacity={0.8 * Math.min(1, on * 2)} strokeDasharray={total} strokeDashoffset={total * (1 - Math.min(1, on))} />
      <path d={pts} fill="none" stroke={C.lime} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={total} strokeDashoffset={total * (1 - Math.min(1, on))} />
    </svg>
  )
}
