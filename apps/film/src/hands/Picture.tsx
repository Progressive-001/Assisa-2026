// The picture layer: each shot is a photograph (or its five-second moving version) under one slow
// camera move, and each fades in over the one before it. Things that must stay glued to the picture
// (Assisa's screen on the tablet, the line of her voice) are drawn inside it, in the picture's own
// pixels, so they move with it.
import type { ReactNode } from 'react'
import { Freeze, getStaticFiles, Img, OffthreadVideo, Sequence, staticFile, useCurrentFrame } from 'remotion'
import { FPS } from './clock'
import { SHOTS, span, STAGE, type Clip, type Shape, type Shot, type ShotId } from './shots'

const FADE = 0.45
const GRADE = {
  before: 'saturate(0.86) brightness(0.95) contrast(0.98)',
  late: 'saturate(0.68) brightness(0.88) contrast(0.97)',
  after: 'saturate(1.06) brightness(1.02)',
}
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x))
const smooth = (x: number) => x * x * (3 - 2 * x)

/** The clip, slowed just enough to last the shot, and held on its last frame if the shot outlasts it. */
function Moving({ clip, seconds }: { clip: Clip; seconds: number }) {
  const f = useCurrentFrame()
  const usable = clip.len - (clip.from ?? 0) - 0.12
  const rate = clamp(usable / seconds, 0.6, 1)
  const last = Math.floor((usable / rate) * FPS) - 1
  return (
    <Freeze frame={clamp(f, 0, last)}>
      <OffthreadVideo src={staticFile(`pictures/${clip.file}`)} startFrom={Math.round((clip.from ?? 0) * FPS)} playbackRate={rate} muted style={{ position: 'absolute', left: 0, top: 0, width: '100%', height: '100%' }} />
    </Freeze>
  )
}

function One({ shot, shape, t, children }: { shot: Shot; shape: Shape; t: number; children?: ReactNode }) {
  const files = getStaticFiles()
  const here = (name: string) => files.some((f) => f.name === `pictures/${name}`)
  const [from, to] = span(shot.id)
  const { win } = STAGE[shape]
  const clip = shot.clip && here(shot.clip.file) ? shot.clip : undefined
  if (!clip && !here(shot.still)) return null
  // The picture's own size: the clip's when it plays, so what is drawn on it lines up.
  const pw = clip ? clip.w : shot.w
  const ph = clip ? clip.h : shot.h
  const [a, b] = shot[shape]
  const p = smooth(clamp((t - from) / (to - from + FADE), 0, 1))
  const s = a.s + (b.s - a.s) * p
  const fx = a.fx + (b.fx - a.fx) * p
  const fy = a.fy + (b.fy - a.fy) * p
  const k = Math.max(win.w / pw, win.h / ph) * s
  const tx = clamp(win.w / 2 - fx * pw * k, win.w - pw * k, 0)
  const ty = clamp(win.h / 2 - fy * ph * k, win.h - ph * k, 0)
  const opacity = from <= 0 ? 1 : smooth(clamp((t - from) / FADE, 0, 1))
  const filter = `${GRADE[shot.grade]}${shot.soft ? ' blur(14px) brightness(0.6)' : ''}`
  return (
    <div style={{ position: 'absolute', left: win.x, top: win.y, width: win.w, height: win.h, overflow: 'hidden', opacity }}>
      <div style={{ position: 'absolute', left: 0, top: 0, width: pw, height: ph, transformOrigin: '0 0', transform: `translate(${tx.toFixed(2)}px, ${ty.toFixed(2)}px) scale(${k.toFixed(5)})` }}>
        <div style={{ position: 'absolute', inset: 0, filter }}>
          {clip ? (
            <Sequence from={Math.round(from * FPS)} layout="none">
              <Moving clip={clip} seconds={to - from + FADE} />
            </Sequence>
          ) : (
            <Img src={staticFile(`pictures/${shot.still}`)} style={{ position: 'absolute', left: 0, top: 0, width: '100%', height: '100%' }} />
          )}
        </div>
        {children}
      </div>
    </div>
  )
}

/** In the tall film the picture is a band across the middle: the same picture, soft and dark, fills the rest. */
function Behind({ shot, t }: { shot: Shot; t: number }) {
  const files = getStaticFiles()
  if (!files.some((f) => f.name === `pictures/${shot.still}`)) return null
  const [from] = span(shot.id)
  const opacity = from <= 0 ? 1 : smooth(clamp((t - from) / FADE, 0, 1))
  return <Img src={staticFile(`pictures/${shot.still}`)} style={{ position: 'absolute', left: 0, top: 0, width: '100%', height: '100%', objectFit: 'cover', transform: 'scale(1.2)', filter: 'blur(36px) brightness(0.42) saturate(0.9)', opacity }} />
}

/** Every shot that is on screen now (the one playing, and the one it is fading in over). */
export default function Pictures({ shape, t, inside }: { shape: Shape; t: number; inside?: Partial<Record<ShotId, ReactNode>> }) {
  const live = SHOTS.filter((s) => {
    const [from, to] = span(s.id)
    return t >= from - 0.05 && t < to + FADE + 0.05
  })
  return (
    <>
      {shape === 'tall' && live.map((s) => <Behind key={`b-${s.id}`} shot={s} t={t} />)}
      {live.map((s) => (
        <One key={s.id} shot={s} shape={shape} t={t}>
          {inside?.[s.id]}
        </One>
      ))}
    </>
  )
}
