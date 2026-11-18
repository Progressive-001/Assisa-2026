// The stage: near-black, lit only from outside the frame. Soft lights drift past the edges and answer
// the film's hits; a faint grain sits over everything; and one camera holds every scene, always
// drifting a little, shaking on the hits.
import { useMemo, type ReactNode } from 'react'
import { useCurrentFrame } from 'remotion'
import { C } from '../theme'
import { FPS, H, T, W } from './clock'
import { clamp, E, tw } from './light'

/** The moments the whole stage answers: a screen lands, Assisa arrives, her mark lands, the light comes home. */
const HITS: [number, number][] = [
  [T.screens[0], 0.7],
  [T.screens[1], 0.35],
  [T.screens[2], 0.35],
  [T.lift, 1],
  [T.checked, 0.5],
  [T.logo, 1.2],
  [T.land, 0.7],
]
const energy = (t: number) => HITS.reduce((sum, [at, size]) => (t >= at ? sum + size * Math.exp(-(t - at) / 0.55) : sum), 0)

export function Backdrop() {
  const t = useCurrentFrame() / FPS
  const lift = 1 + 0.55 * clamp(energy(t), 0, 1.4)
  // Four lights on a wide loop round the frame, mostly out of sight.
  const lights: [string, number, number, number][] = [
    ['228, 242, 34', 0.13, 0.4, 980],
    ['56, 88, 220', 0.2, 2.3, 1150],
    ['29, 43, 83', 0.45, 3.9, 1250],
    ['255, 238, 205', 0.07, 5.2, 900],
  ]
  const layers = lights.map(([rgb, alpha, phase, size]) => {
    const a = phase + t * 0.075
    const x = W / 2 + Math.cos(a) * 1180
    const y = H / 2 + Math.sin(a) * 700
    return `radial-gradient(${size}px circle at ${x.toFixed(0)}px ${y.toFixed(0)}px, rgba(${rgb}, ${(alpha * lift).toFixed(3)}), rgba(${rgb}, 0) 100%)`
  })
  return <div style={{ position: 'absolute', inset: 0, backgroundColor: C.void, backgroundImage: layers.join(', ') }} />
}

/** A wide, soft ring of light behind the hero of a scene. */
export function Halo({ x, y, size, opacity }: { x: number; y: number; size: number; opacity: number }) {
  const t = useCurrentFrame() / FPS
  if (opacity <= 0.001) return null
  return (
    <div
      style={{
        position: 'absolute',
        left: x - size / 2,
        top: y - size / 2,
        width: size,
        height: size,
        borderRadius: '50%',
        background: `conic-gradient(from ${(t * 14) % 360}deg, rgba(228,242,34,0.75), rgba(56,88,220,0.9), rgba(228,242,34,0.15), rgba(56,88,220,0.6), rgba(228,242,34,0.75))`,
        WebkitMaskImage: 'radial-gradient(circle, transparent 52%, #000 60%, #000 66%, transparent 72%)',
        maskImage: 'radial-gradient(circle, transparent 52%, #000 60%, #000 66%, transparent 72%)',
        filter: 'blur(46px)',
        opacity,
      }}
    />
  )
}

/** A ring of light that opens out from a hit and fades. */
export function Burst({ at, x, y, size = 900 }: { at: number; x: number; y: number; size?: number }) {
  const t = useCurrentFrame() / FPS
  if (t < at || t > at + 0.9) return null
  const p = tw(t, at, at + 0.9, E.out)
  const d = 60 + p * size
  return <div style={{ position: 'absolute', left: x - d / 2, top: y - d / 2, width: d, height: d, borderRadius: '50%', border: `${3 + (1 - p) * 5}px solid ${C.lime}`, opacity: (1 - p) * 0.7, filter: 'blur(1.5px)' }} />
}

/** One camera for the whole film: a slow drift and push so no frame is ever still, and a shake on each hit. */
export function Camera({ children }: { children: ReactNode }) {
  const t = useCurrentFrame() / FPS
  let sx = 0
  let sy = 0
  for (const [at, size] of HITS) {
    if (t < at || t > at + 0.45) continue
    const k = size * 11 * Math.exp(-(t - at) / 0.11)
    sx += k * Math.sin((t - at) * 95)
    sy += k * 0.7 * Math.cos((t - at) * 81)
  }
  // The pen scratching: the frame trembles with it.
  if (t > T.scribble[0] && t < T.scribble[1] + 0.05) {
    sx += 3.2 * Math.sin(t * 190)
    sy += 2.2 * Math.sin(t * 143 + 1)
  }
  const x = 9 * Math.sin(t * 0.31) + sx
  const y = 6 * Math.sin(t * 0.43 + 1) + sy
  // A slow push-in through the conversation, eased back for the close.
  const push = 1.022 + 0.008 * Math.sin(t * 0.23) + 0.022 * tw(t, T.lift, T.checked, (v) => v) * (1 - tw(t, T.desk, T.card, E.inOut))
  return <div style={{ position: 'absolute', inset: 0, transform: `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) scale(${push.toFixed(4)})`, transformOrigin: '50% 50%' }}>{children}</div>
}

/** Darker towards the corners, and a fine grain that changes every frame (the same on every render). */
export function Finish() {
  const frame = useCurrentFrame()
  const grain = useMemo(() => {
    const size = 256
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    const g = canvas.getContext('2d')
    if (!g) return ''
    const image = g.createImageData(size, size)
    let seed = 0x9e3779b9
    for (let i = 0; i < size * size; i++) {
      // mulberry32: a small seeded generator, so the grain is identical on every render.
      seed = (seed + 0x6d2b79f5) | 0
      let v = Math.imul(seed ^ (seed >>> 15), 1 | seed)
      v = (v + Math.imul(v ^ (v >>> 7), 61 | v)) ^ v
      const n = (((v ^ (v >>> 14)) >>> 0) / 4294967296) * 255
      image.data[i * 4] = n
      image.data[i * 4 + 1] = n
      image.data[i * 4 + 2] = n
      image.data[i * 4 + 3] = 255
    }
    g.putImageData(image, 0, 0)
    return canvas.toDataURL('image/png')
  }, [])
  return (
    <>
      <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(ellipse at center, rgba(0,0,0,0) 58%, rgba(0,0,0,0.5) 100%)' }} />
      {grain && <div style={{ position: 'absolute', inset: 0, backgroundImage: `url(${grain})`, backgroundPosition: `${(frame * 97) % 256}px ${(frame * 59) % 256}px`, mixBlendMode: 'overlay', opacity: 0.085 }} />}
    </>
  )
}
