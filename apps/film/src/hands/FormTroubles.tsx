// "A name she can't read. An account number, one digit short." Two pieces of a paper form, drawn in
// the form's own boxes and ink, over the picture of the stack on her desk ("Behind the glass").
import { E, spring, tw } from '../film/light'
import { C, MONO, SANS } from '../theme'
import type { Shape } from './story'

const PAPER = '#fbf9f3'
const INK = '#1b2f78'

/** Handwriting nobody could read: a pen line that never quite makes letters. */
function scrawl(seed: number, width: number): string {
  let d = 'M 0 30'
  let x = 0
  let i = 0
  while (x < width) {
    const step = 16 + 12 * Math.abs(Math.sin(seed + i * 1.9))
    const up = 26 * Math.sin(seed * 2 + i * 2.7) - 6
    const dip = 10 * Math.cos(seed + i * 1.3)
    d += ` q ${(step * 0.5).toFixed(1)} ${(-up).toFixed(1)} ${step.toFixed(1)} ${dip.toFixed(1)}`
    x += step
    i++
  }
  return d
}

export default function FormTroubles({ shape, t, at, from, until }: { shape: Shape; t: number; at: [number, number]; from: number; until: number }) {
  if (t < from || t > until + 0.4) return null
  const out = 1 - tw(t, until - 0.15, until + 0.25)
  const g = shape === 'wide' ? { x: 1000, y: [210, 520], w: 800, u: 1.12 } : { x: 44, y: [1262, 1520], w: 992, u: 1.16 }
  const u = g.u
  const card = (i: number, label: string, verdict: string, body: React.ReactNode) => {
    const p = spring(t, at[i], 3.2, 0.7)
    const mark = tw(t, at[i] + 0.45, at[i] + 0.8, E.out)
    return (
      <div key={label} style={{ position: 'absolute', left: g.x, top: g.y[i], width: g.w, boxSizing: 'border-box', padding: `${22 * u}px ${28 * u}px ${24 * u}px`, borderRadius: 14, background: PAPER, boxShadow: '0 30px 80px rgba(0, 0, 0, 0.45)', fontFamily: SANS, opacity: Math.min(1, p * 2) * out, transform: `translateY(${((1 - p) * 34).toFixed(1)}px) rotate(${i ? 0.8 : -0.9}deg)` }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <span style={{ fontFamily: MONO, fontSize: 17 * u, fontWeight: 600, letterSpacing: '0.12em', color: C.paperLabel }}>{label}</span>
          <span style={{ fontSize: 22 * u, fontWeight: 700, color: C.serial, opacity: mark }}>{verdict}</span>
        </div>
        {body}
      </div>
    )
  }
  const written = tw(t, at[0] + 0.1, at[0] + 0.7)
  const box = 58 * u
  return (
    <>
      {card(
        0,
        'CUSTOMER NAME',
        'Can’t be read',
        <div style={{ marginTop: 10 * u, height: 78 * u, boxSizing: 'border-box', border: '2px solid #8d8a80', padding: `${8 * u}px ${14 * u}px`, overflow: 'hidden' }}>
          <svg width={g.w - 90 * u} height={60 * u} viewBox={`0 0 ${(g.w - 90 * u) / u} 60`} style={{ display: 'block' }}>
            <path d={scrawl(1.7, 430)} fill="none" stroke={INK} strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - written} />
          </svg>
        </div>,
      )}
      {card(
        1,
        'ACCOUNT NUMBER',
        'One digit short',
        <div style={{ marginTop: 10 * u, display: 'flex', gap: 6 * u }}>
          {'012345678 '.split('').map((digit, i) => {
            const missing = i === 9
            const on = tw(t, at[1] + 0.1 + i * 0.04, at[1] + 0.25 + i * 0.04)
            return (
              <span key={i} style={{ width: box, height: box * 1.15, boxSizing: 'border-box', border: `2px solid ${missing ? C.serial : '#8d8a80'}`, background: missing ? 'rgba(180, 40, 46, 0.1)' : 'transparent', display: 'grid', placeItems: 'center', fontSize: 34 * u, fontWeight: 500, color: INK }}>
                <span style={{ opacity: on }}>{missing ? '' : digit}</span>
              </span>
            )
          })}
        </div>,
      )}
    </>
  )
}
