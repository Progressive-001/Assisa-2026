// For the teaser: the seal that lands on the finished form, and the closing title.
import type { CSSProperties } from 'react'
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion'
import { C, SANS } from '../theme'

const ease = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const

/** The seal on the finished form: a lime tick that lands on the paper's corner, "Confirmed". */
export function Seal({ style }: { style?: CSSProperties }) {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const land = spring({ frame, fps, config: { damping: 11, mass: 0.7 } })
  return (
    <div style={{ position: 'absolute', display: 'flex', alignItems: 'center', gap: 14, fontFamily: SANS, transform: `translate(-50%, -50%) scale(${1.6 - land * 0.6}) rotate(-6deg)`, opacity: Math.min(1, land * 1.6), ...style }}>
      <span style={{ width: 84, height: 84, borderRadius: '50%', background: C.lime, color: C.void, display: 'grid', placeItems: 'center', fontSize: 50, fontWeight: 800, boxShadow: '0 12px 40px rgba(228,242,34,0.45), 0 0 0 5px #08090a' }}>✓</span>
      <span style={{ padding: '10px 20px', borderRadius: 999, background: C.void, color: C.lime, fontSize: 30, fontWeight: 700, boxShadow: '0 0 0 2px rgba(228,242,34,0.6)' }}>Confirmed</span>
    </div>
  )
}

/** The close: Assisa's mark, the line, and where to try her. */
export function Brand() {
  const frame = useCurrentFrame()
  const { fps, width, height } = useVideoConfig()
  const tall = height > width
  const mark = spring({ frame, fps, config: { damping: 16 } })
  const words = interpolate(frame, [8, 24], [0, 1], ease)
  const small = interpolate(frame, [20, 36], [0, 1], ease)
  return (
    <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', fontFamily: SANS }}>
      <div style={{ textAlign: 'center' }}>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 22, transform: `scale(${0.8 + mark * 0.2})`, opacity: mark }}>
          <span style={{ width: 104, height: 104, borderRadius: 26, background: C.lime, color: C.void, display: 'grid', placeItems: 'center', fontSize: 62, fontWeight: 800 }}>A</span>
          <span style={{ fontSize: 96, fontWeight: 700, color: C.white, letterSpacing: '-0.02em' }}>Assisa</span>
        </div>
        <div style={{ marginTop: 26, fontSize: tall ? 44 : 46, color: C.mist, opacity: words }}>Forms made easy, by voice or text.</div>
        <div style={{ marginTop: 34, display: 'inline-block', padding: '18px 34px', borderRadius: 999, background: C.lime, color: C.void, fontSize: 34, fontWeight: 700, opacity: small }}>Try the demo</div>
        <div style={{ marginTop: 18, fontSize: 24, color: C.fog, opacity: small }}>Preparing its first pilot</div>
      </div>
    </div>
  )
}
