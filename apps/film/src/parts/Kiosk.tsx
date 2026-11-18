// Assisa's side of the scene: the kiosk tablet on its stand, her mark and the line she is saying,
// and the lime sound waves that carry what the customer says to the paper.
import type { CSSProperties } from 'react'
import { interpolate, useCurrentFrame, useVideoConfig } from 'remotion'
import { C, SANS } from '../theme'

/** The kiosk tablet, with Assisa speaking `line` (empty: listening). `talking`: her voice is on. */
export function KioskTablet({ line, talking, style }: { line: string; talking: boolean; style?: CSSProperties }) {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const t = frame / fps
  // Her voice, as bars that move with it (or breathe while she listens).
  const bars = Array.from({ length: 9 }, (_, i) => {
    const level = talking ? 0.35 + 0.65 * Math.abs(Math.sin(t * 9 + i * 1.3) * Math.sin(t * 4.1 + i * 0.7)) : 0.18 + 0.08 * Math.sin(t * 2 + i)
    return level
  })
  return (
    <div style={{ position: 'absolute', width: 520, ...style }}>
      <div
        style={{
          borderRadius: 44,
          padding: 22,
          background: 'linear-gradient(160deg, #1c1d20, #0c0d0e)',
          boxShadow: '0 40px 90px rgba(0,0,0,0.55), inset 0 0 0 2px #2a2c31',
        }}
      >
        <div style={{ borderRadius: 26, background: '#f4f5f6', padding: '30px 30px 34px', fontFamily: SANS, minHeight: 300 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <span
              style={{
                width: 64,
                height: 64,
                borderRadius: 16,
                background: C.void,
                color: C.lime,
                display: 'grid',
                placeItems: 'center',
                fontSize: 36,
                fontWeight: 700,
                boxShadow: talking ? `0 0 0 6px rgba(228,242,34,0.35)` : 'none',
              }}
            >
              A
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, height: 44 }}>
              {bars.map((l, i) => (
                <i key={i} style={{ display: 'block', width: 7, height: `${Math.round(l * 44)}px`, borderRadius: 4, background: talking ? '#9fae10' : '#c9ccd2' }} />
              ))}
            </div>
          </div>
          <p style={{ marginTop: 26, fontSize: 36, fontWeight: 600, lineHeight: 1.22, color: '#111214', minHeight: 132 }}>{line}</p>
          <div style={{ marginTop: 10, height: 64, borderRadius: 32, background: '#fff', boxShadow: 'inset 0 0 0 2px #d9dce1', display: 'flex', alignItems: 'center', padding: '0 24px', color: '#8a8f98', fontSize: 24 }}>
            {talking ? 'Assisa is speaking…' : 'Listening…'}
          </div>
        </div>
      </div>
      {/* The stand. */}
      <div style={{ width: 120, height: 70, margin: '0 auto', background: 'linear-gradient(#1a1b1e, #0e0f10)', clipPath: 'polygon(30% 0, 70% 0, 100% 100%, 0 100%)' }} />
    </div>
  )
}

/** Lime waves travelling from (x1,y1) to (x2,y2) (pixels): what the customer says, carried to the paper. */
export function SoundWaves({ x1, y1, x2, y2, on }: { x1: number; y1: number; x2: number; y2: number; on: number }) {
  const frame = useCurrentFrame()
  const { width, height } = useVideoConfig()
  // Mostly sideways: the waves arc over. Mostly upwards (portrait): they bow out to one side.
  const upright = Math.abs(x2 - x1) < 120
  const mx = (x1 + x2) / 2 + (upright ? 190 : 0)
  const my = upright ? (y1 + y2) / 2 : Math.min(y1, y2) - 160
  const d = `M ${x1} ${y1} Q ${mx} ${my} ${x2} ${y2}`
  return (
    <svg width={width} height={height} style={{ position: 'absolute', inset: 0, opacity: on }}>
      {[0, 1, 2].map((i) => {
        const offset = interpolate((frame + i * 7) % 22, [0, 22], [0, -0.11])
        return (
          <path
            key={i}
            d={d}
            fill="none"
            stroke={C.lime}
            strokeWidth={6 - i * 1.5}
            strokeLinecap="round"
            pathLength={1}
            strokeDasharray="0.05 0.06"
            strokeDashoffset={offset}
            opacity={0.85 - i * 0.22}
          />
        )
      })}
    </svg>
  )
}
