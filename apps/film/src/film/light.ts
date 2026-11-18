// The one light that runs through the whole film and never stops: Assisa's voice, drawn as a line.
// Its path is a list of jobs (trace this outline, run under these words, write in this box), each
// with its own window of time; between two jobs it glides over in an arc. Where it is at any moment
// is a pure function of the time, so every render is the same.
import { Easing } from 'remotion'

export type Pt = readonly [number, number]

/** One job: where the light is as `p` goes 0 → 1 across [t0, t1]. `paper`: it is ink on the paper, not light. */
export type Seg = { t0: number; t1: number; at: (p: number, t: number) => Pt; paper?: boolean; ease?: (x: number) => number }

export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))
export const mix = (a: number, b: number, p: number) => a + (b - a) * p

export const E = {
  /** Fast out, slow in: most moves. */
  io: Easing.bezier(0.4, 0, 0.2, 1),
  /** A long settle: words, cards, landings. */
  out: Easing.bezier(0.16, 1, 0.3, 1),
  /** The camera, and anything that travels. */
  inOut: Easing.bezier(0.65, 0, 0.35, 1),
  /** Exits. */
  in: Easing.bezier(0.5, 0, 0.75, 0),
}

/** 0 → 1 across [t0, t1], eased. */
export const tw = (t: number, t0: number, t1: number, e: (x: number) => number = E.io) => e(clamp((t - t0) / Math.max(1e-6, t1 - t0)))

/** A damped spring from 0 to 1 starting at t0: a small overshoot, for things that land. */
export function spring(t: number, t0: number, hz = 3.4, damping = 0.7) {
  const x = t - t0
  if (x <= 0) return 0
  const w = hz * 2 * Math.PI
  const wd = w * Math.sqrt(1 - damping * damping)
  return 1 - Math.exp(-damping * w * x) * (Math.cos(wd * x) + ((damping * w) / wd) * Math.sin(wd * x))
}

/** A straight run from a to b. */
export const run = (a: Pt, b: Pt) => (p: number): Pt => [mix(a[0], b[0], p), mix(a[1], b[1], p)]

/** The outline of a rounded rectangle, clockwise from the top-left corner; `p` is the share of the way round. */
export function outline(cx: number, cy: number, w: number, h: number, r: number) {
  const sw = w - 2 * r
  const sh = h - 2 * r
  const arc = (Math.PI * r) / 2
  const total = 2 * (sw + sh) + 4 * arc
  const x0 = cx - w / 2
  const y0 = cy - h / 2
  return (p: number): Pt => {
    let d = (((p % 1) + 1) % 1) * total
    if (d <= sw) return [x0 + r + d, y0]
    d -= sw
    if (d <= arc) return [x0 + w - r + Math.sin(d / r) * r, y0 + r - Math.cos(d / r) * r]
    d -= arc
    if (d <= sh) return [x0 + w, y0 + r + d]
    d -= sh
    if (d <= arc) return [x0 + w - r + Math.cos(d / r) * r, y0 + h - r + Math.sin(d / r) * r]
    d -= arc
    if (d <= sw) return [x0 + w - r - d, y0 + h]
    d -= sw
    if (d <= arc) return [x0 + r - Math.sin(d / r) * r, y0 + h - r + Math.cos(d / r) * r]
    d -= arc
    if (d <= sh) return [x0, y0 + h - r - d]
    d -= sh
    return [x0 + r - Math.cos(d / r) * r, y0 + r - Math.sin(d / r) * r]
  }
}

/** Never quite stopping: mostly eased, a little steady. */
const glide = (x: number) => 0.25 * x + 0.75 * E.inOut(x)

export type Light = {
  /** Where the light is at `t`, and how much it is ink on paper (0 = light, 1 = ink). */
  at: (t: number) => { pt: Pt; paper: number }
  first: number
  last: number
}

export function makeLight(segs: Seg[]): Light {
  const list = [...segs].sort((a, b) => a.t0 - b.t0)
  const first = list[0].t0
  const last = list[list.length - 1].t1
  const at = (time: number) => {
    const t = clamp(time, first, last)
    let prev: Seg | undefined
    for (const s of list) {
      if (t < s.t0 && prev) {
        // Between two jobs: glide from where the last one ended to where the next begins, in an arc.
        const a = prev.at(1, prev.t1)
        const b = s.at((s.ease ?? E.io)(0), s.t0)
        const p = glide(clamp((t - prev.t1) / Math.max(1e-6, s.t0 - prev.t1)))
        const dx = b[0] - a[0]
        const dy = b[1] - a[1]
        const far = Math.hypot(dx, dy)
        const bow = far < 60 ? 0 : Math.min(240, far * 0.24)
        // The arc bows upwards (or to the left, for an up-and-down move).
        let nx = dy / (far || 1)
        let ny = -dx / (far || 1)
        if (ny > 0 || (ny === 0 && nx > 0)) {
          nx = -nx
          ny = -ny
        }
        const cx = (a[0] + b[0]) / 2 + nx * bow
        const cy = (a[1] + b[1]) / 2 + ny * bow
        const q = 1 - p
        const pt: Pt = [q * q * a[0] + 2 * q * p * cx + p * p * b[0], q * q * a[1] + 2 * q * p * cy + p * p * b[1]]
        const paper = prev.paper && s.paper ? 1 : prev.paper ? clamp(1 - p / 0.3) : s.paper ? clamp((p - 0.7) / 0.3) : 0
        return { pt, paper }
      }
      if (t <= s.t1) {
        const p = (s.ease ?? E.io)(clamp((t - s.t0) / Math.max(1e-6, s.t1 - s.t0)))
        return { pt: s.at(p, t), paper: s.paper ? 1 : 0 }
      }
      prev = s
    }
    const end = list[list.length - 1]
    return { pt: end.at(1, end.t1), paper: end.paper ? 1 : 0 }
  }
  return { at, first, last }
}
