// The words on screen: most people watch with the sound off, so the captions carry the story.
// "line": the story's own captions. "said": what someone says (a customer, in the real branch), in
// quotes. "title": the big lines ("Say it. Don't write it.").
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion'
import { C, SANS } from '../theme'

export default function Caption({ text, kind = 'line', at = 'bottom', duration }: { text: string; kind?: 'line' | 'said' | 'title'; at?: 'bottom' | 'top' | 'middle'; duration: number }) {
  const frame = useCurrentFrame()
  const { fps, width, height } = useVideoConfig()
  const tall = height > width
  const enter = spring({ frame, fps, config: { damping: 200 }, durationInFrames: 12 })
  const leave = interpolate(frame, [duration - 8, duration], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })
  const opacity = Math.min(enter, leave)
  const lift = (1 - enter) * 18
  const size = kind === 'title' ? (tall ? 96 : 104) : tall ? 54 : 50
  const place = at === 'middle' ? 'center' : at === 'top' ? 'flex-start' : 'flex-end'
  // Portrait: the captions sit in the band between the paper (above) and the kiosk (below).
  const pad = tall ? (at === 'bottom' ? 640 : 260) : at === 'bottom' ? 90 : 80
  return (
    <AbsoluteFill style={{ justifyContent: place, alignItems: 'center', padding: `${pad}px 8%`, pointerEvents: 'none' }}>
      <div
        style={{
          opacity,
          transform: `translateY(${lift}px)`,
          fontFamily: SANS,
          fontSize: size,
          fontWeight: kind === 'title' ? 700 : 600,
          fontStyle: kind === 'said' ? 'italic' : 'normal',
          letterSpacing: kind === 'title' ? '-0.02em' : '-0.01em',
          lineHeight: 1.15,
          color: C.white,
          textAlign: 'center',
          maxWidth: tall ? 900 : 1500,
          padding: kind === 'title' ? 0 : '14px 30px 18px',
          borderRadius: 18,
          background: kind === 'title' ? 'none' : 'rgba(8, 9, 10, 0.72)',
          textShadow: kind === 'title' ? '0 4px 40px rgba(0,0,0,0.6)' : 'none',
        }}
      >
        {kind === 'said' ? `“${text}”` : text}
      </div>
    </AbsoluteFill>
  )
}
