// Shared helpers for Assisa's world: where things sit for each frame shape, how the paper's pose eases
// from one keyframe to the next, and how scene units map to pixels.
import { Easing, interpolate } from 'remotion'
import type { PaperPose } from './PaperSheet'

/** The camera (PaperSheet): field of view 32°, 6.4 units away. */
const VISIBLE = 2 * 6.4 * Math.tan((16 * Math.PI) / 180)

/** Pixels per scene unit, and a scene point → pixels on the frame. */
export function toPixels(width: number, height: number) {
  const unit = height / VISIBLE
  return { unit, at: (x: number, y: number) => ({ x: width / 2 + x * unit, y: height / 2 - y * unit }) }
}

export type Shape = 'wide' | 'tall' | 'square'
export const shapeOf = (width: number, height: number): Shape => (width > height * 1.2 ? 'wide' : height > width * 1.2 ? 'tall' : 'square')

export const pose = (p: Partial<PaperPose>): PaperPose => ({ x: 0, y: 0, scale: 1, rotX: 0, rotY: 0, rotZ: 0, wave: 1, opacity: 1, ...p })

/** The paper's pose at `frame`, eased between keyframes ([frame, pose] in order). */
export function poseAt(frame: number, keys: [number, PaperPose][]): PaperPose {
  const frames = keys.map(([f]) => f)
  const k = (name: keyof PaperPose) =>
    interpolate(
      frame,
      frames,
      keys.map(([, p]) => p[name]),
      { easing: Easing.inOut(Easing.cubic), extrapolateLeft: 'clamp', extrapolateRight: 'clamp' },
    )
  return { x: k('x'), y: k('y'), scale: k('scale'), rotX: k('rotX'), rotY: k('rotY'), rotZ: k('rotZ'), wave: k('wave'), opacity: k('opacity') }
}

/** A little life on top of a pose: a slow sway and bob, so the sheet never hangs still. */
export function sway(p: PaperPose, t: number, amount = 1): PaperPose {
  return { ...p, rotY: p.rotY + amount * 0.07 * Math.sin(t * 0.55), rotX: p.rotX + amount * 0.035 * Math.sin(t * 0.8 + 1), y: p.y + amount * 0.04 * Math.sin(t * 0.9) }
}

/** The part of `text` written by `p` (0 → 1), letter by letter. */
export const written = (text: string, p: number) => text.slice(0, Math.round(Math.min(1, Math.max(0, p)) * [...text].length))

/** 0 → 1 across [from, to] frames. */
export const span = (frame: number, from: number, to: number) => interpolate(frame, [from, to], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })
