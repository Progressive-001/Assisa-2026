// The stage, in each design: near-black and lit from outside the frame (night); bright, soft white
// with a floor of dots that fades away (day); or black and lime swapping in a circle that opens from
// the light (pop). Over it: one camera for the whole film, and a fine grain.
import { useMemo, type ReactNode } from 'react'
import { useCurrentFrame } from 'remotion'
import { C } from '../theme'
import { FPS, T } from './clock'
import type { Layout } from './layout'
import { clamp, E, tw } from './light'
import { useFilm, useT, useTone } from './setup'

/** The moments the whole stage answers (gently: the story is told by the voices): the first screen, Assisa's arrival, the tick, her mark, the light coming home. */
const HITS: [number, number][] = [
  [T.screens[0], 0.4],
  [T.lift, 0.8],
  [T.checked, 0.35],
  [T.logo, 0.9],
  [T.land, 0.5],
]
const energy = (t: number) => HITS.reduce((sum, [at, size]) => (t >= at ? sum + size * Math.exp(-(t - at) / 0.55) : sum), 0)

/** Soft lights on a wide loop round the frame, mostly out of sight: [colour, strength, where on the loop, size]. */
function lights(L: Layout, t: number, list: [string, number, number, number][], lift = 1) {
  return list.map(([rgb, alpha, phase, size]) => {
    const a = phase + t * 0.075
    const x = L.W / 2 + Math.cos(a) * L.W * 0.61
    const y = L.H / 2 + Math.sin(a) * L.H * 0.65
    return `radial-gradient(${size}px circle at ${x.toFixed(0)}px ${y.toFixed(0)}px, rgba(${rgb}, ${(alpha * lift).toFixed(3)}), rgba(${rgb}, 0) 100%)`
  })
}

const night = (L: Layout, t: number) => ({
  backgroundColor: C.void,
  backgroundImage: lights(
    L,
    t,
    [
      ['228, 242, 34', 0.13, 0.4, 980],
      ['56, 88, 220', 0.2, 2.3, 1150],
      ['29, 43, 83', 0.45, 3.9, 1250],
      ['255, 238, 205', 0.07, 5.2, 900],
    ],
    1 + 0.55 * clamp(energy(t), 0, 1.4),
  ).join(', '),
})

/** The film's own stage: soft graphite, a little dim and heavy through the wait, lifting as Assisa arrives. */
const slate = (L: Layout, t: number) => {
  const up = tw(t, T.lift - 0.4, T.lift + 0.9, E.inOut)
  const tint = (a: number, b: number) => Math.round(a + (b - a) * up)
  return {
    backgroundColor: `rgb(${tint(36, 56)}, ${tint(40, 62)}, ${tint(47, 72)})`,
    backgroundImage: [
      `radial-gradient(${Math.round(L.H * 1.2)}px circle at 50% 40%, rgba(172,186,212,${(0.14 + 0.16 * up).toFixed(3)}), rgba(172,186,212,0) 70%)`,
      ...lights(L, t, [
        ['228, 242, 34', 0.09 + 0.06 * up, 0.4, 980],
        ['120, 150, 255', 0.1, 2.3, 1150],
        ['255, 238, 205', 0.06, 5.2, 900],
      ]),
      'linear-gradient(to bottom, rgba(0,0,0,0) 48%, rgba(0,0,0,0.32) 100%)',
    ].join(', '),
  }
}

const day = (L: Layout, t: number) => ({
  backgroundColor: '#eef1f5',
  backgroundImage: [
    // Brightest where the hero stands; a little deeper towards the floor.
    `radial-gradient(${Math.round(L.H * 1.15)}px circle at 50% 40%, rgba(255,255,255,0.95), rgba(255,255,255,0) 70%)`,
    ...lights(L, t, [
      ['228, 242, 34', 0.2, 0.4, 1000],
      ['56, 88, 220', 0.1, 2.6, 1100],
      ['228, 242, 34', 0.12, 4.4, 900],
    ]),
    'linear-gradient(to bottom, rgba(120,135,165,0) 52%, rgba(120,135,165,0.24) 100%)',
  ].join(', '),
})

const lime = (L: Layout) => ({
  backgroundColor: C.lime,
  backgroundImage: [`radial-gradient(${Math.round(L.H * 1.1)}px circle at 50% 44%, rgba(255,255,255,0.4), rgba(255,255,255,0) 70%)`, 'radial-gradient(ellipse at center, rgba(70,80,0,0) 58%, rgba(70,80,0,0.28) 100%)'].join(', '),
})

export function Backdrop() {
  const { L, look, light } = useFilm()
  const t = useT()
  const fill = { position: 'absolute', inset: 0 } as const
  if (look.id === 'night') return <div style={{ ...fill, ...night(L, t) }} />
  if (look.id === 'slate') {
    return (
      <>
        <div style={{ ...fill, ...slate(L, t) }} />
        {/* The floor: faint rows of dots running away from us, so there is depth but no horizon. */}
        <div
          style={{
            position: 'absolute',
            left: '-30%',
            width: '160%',
            top: '56%',
            height: '80%',
            transformOrigin: '50% 0%',
            transform: 'perspective(1100px) rotateX(66deg)',
            backgroundImage: 'radial-gradient(circle, rgba(255,255,255,0.2) 2.2px, rgba(255,255,255,0) 3px)',
            backgroundSize: '46px 46px',
            backgroundPosition: `${(t * 9).toFixed(1)}px ${(t * 14).toFixed(1)}px`,
            WebkitMaskImage: 'linear-gradient(to bottom, rgba(0,0,0,0) 0%, #000 34%, #000 68%, rgba(0,0,0,0) 100%)',
            maskImage: 'linear-gradient(to bottom, rgba(0,0,0,0) 0%, #000 34%, #000 68%, rgba(0,0,0,0) 100%)',
          }}
        />
      </>
    )
  }
  if (look.id === 'day') {
    return (
      <>
        <div style={{ ...fill, ...day(L, t) }} />
        {/* The floor: rows of dots running away from us, fading into the white, so there is depth but no horizon. */}
        <div
          style={{
            position: 'absolute',
            left: '-30%',
            width: '160%',
            top: '56%',
            height: '80%',
            transformOrigin: '50% 0%',
            transform: 'perspective(1100px) rotateX(66deg)',
            backgroundImage: 'radial-gradient(circle, rgba(30,45,90,0.26) 2.2px, rgba(30,45,90,0) 3px)',
            backgroundSize: '46px 46px',
            backgroundPosition: `${(t * 9).toFixed(1)}px ${(t * 14).toFixed(1)}px`,
            WebkitMaskImage: 'linear-gradient(to bottom, rgba(0,0,0,0) 0%, #000 34%, #000 68%, rgba(0,0,0,0) 100%)',
            maskImage: 'linear-gradient(to bottom, rgba(0,0,0,0) 0%, #000 34%, #000 68%, rgba(0,0,0,0) 100%)',
          }}
        />
      </>
    )
  }
  // Pop: the stage that is there, and (during a change) the next one opening in a circle from the light.
  const wipe = [...look.wipes].reverse().find((w) => t >= w.at)
  const style = (bright: boolean) => (bright ? lime(L) : night(L, t))
  if (!wipe) return <div style={{ ...fill, ...style(false) }} />
  const p = tw(t, wipe.at, wipe.at + wipe.over, E.inOut)
  if (p >= 1) return <div style={{ ...fill, ...style(wipe.bright) }} />
  const [x, y] = light ? light.at(wipe.at + wipe.over * 0.4).pt : [L.W / 2, L.H / 2]
  return (
    <>
      <div style={{ ...fill, ...style(!wipe.bright) }} />
      <div style={{ ...fill, ...style(wipe.bright), clipPath: `circle(${(p * Math.hypot(L.W, L.H)).toFixed(0)}px at ${x.toFixed(0)}px ${y.toFixed(0)}px)` }} />
    </>
  )
}

/** A wide, soft ring of light behind the hero of a scene (a dark stage only). */
export function Halo({ x, y, size, opacity }: { x: number; y: number; size: number; opacity: number }) {
  const t = useT()
  const { bright } = useTone()
  if (bright || opacity <= 0.001) return null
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

/** A ring that opens out from a hit and fades. */
export function Burst({ at, x, y, size = 900 }: { at: number; x: number; y: number; size?: number }) {
  const t = useT()
  const tn = useTone()
  if (t < at || t > at + 0.9) return null
  const p = tw(t, at, at + 0.9, E.out)
  const d = 60 + p * size
  return <div style={{ position: 'absolute', left: x - d / 2, top: y - d / 2, width: d, height: d, borderRadius: '50%', border: `${3 + (1 - p) * 5}px solid ${tn.line}`, opacity: (1 - p) * (tn.bright ? 0.35 : 0.7), filter: 'blur(1.5px)' }} />
}

/** One camera for the whole film: a slow drift and push so no frame is ever still, and a shake on each hit. */
export function Camera({ children }: { children: ReactNode }) {
  const t = useT()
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

/** Darker towards the corners, a fine grain (the same on every render), and a dip to dark across a cut's joins. */
export function Finish() {
  const frame = useCurrentFrame()
  const { cut } = useFilm()
  const { bright } = useTone()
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
  const now = frame / FPS
  const dip = cut.joins.reduce((most, j) => Math.max(most, 1 - Math.abs(now - j) / 0.14), 0)
  return (
    <>
      <div style={{ position: 'absolute', inset: 0, background: `radial-gradient(ellipse at center, rgba(0,0,0,0) 58%, rgba(0,0,0,${bright ? 0.12 : 0.5}) 100%)` }} />
      {grain && <div style={{ position: 'absolute', inset: 0, backgroundImage: `url(${grain})`, backgroundPosition: `${(frame * 97) % 256}px ${(frame * 59) % 256}px`, mixBlendMode: 'overlay', opacity: bright ? 0.06 : 0.085 }} />}
      {dip > 0 && <div style={{ position: 'absolute', inset: 0, backgroundColor: C.void, opacity: clamp(dip * 1.4) }} />}
    </>
  )
}
