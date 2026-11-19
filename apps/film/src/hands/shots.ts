// The pictures, in the order the film shows them. Each is a photograph (and, for some, a five-second
// moving version of it) made on Design Arena; the files live in public/pictures, out of git.
//
// A shot says which picture plays, how the camera moves over it (a slow push or drift, never more),
// and how it is graded: a little cool and flat through the wait, a little warm once Assisa is used.
import { T } from './clock'

export type Shape = 'wide' | 'tall'
/** The point of the picture the camera centres on (0–1 across and down), and how close it is (1 fills the frame). */
export type View = { fx: number; fy: number; s: number }
export type Clip = { file: string; w: number; h: number; len: number; from?: number }
export type ShotId = Exclude<keyof typeof T.shots, 'end'>

export type Shot = {
  id: ShotId
  still: string
  w: number
  h: number
  /** A moving version, when there is one. The picture's own size is then the clip's. */
  clip?: Clip
  wide: [View, View]
  tall: [View, View]
  grade: 'before' | 'late' | 'after'
  /** Soft and dark, as a background for something drawn over it. */
  soft?: boolean
}

const v = (fx: number, fy: number, s = 1): View => ({ fx, fy, s })

export const SHOTS: Shot[] = [
  { id: 'hall', still: 'p1-hall.png', w: 2016, h: 1152, clip: { file: 'v1-hall.mp4', w: 1344, h: 768, len: 5.1 }, wide: [v(0.5, 0.5), v(0.5, 0.5, 1.03)], tall: [v(0.42, 0.45), v(0.42, 0.45, 1.05)], grade: 'before' },
  { id: 'kehinde', still: 'p2-kehinde-queue.png', w: 1792, h: 1024, clip: { file: 'v2-kehinde-queue.mp4', w: 1280, h: 720, len: 5.8, from: 0.8 }, wide: [v(0.5, 0.5), v(0.5, 0.5, 1.02)], tall: [v(0.5, 0.5), v(0.5, 0.5, 1.03)], grade: 'before' },
  // Only the start of this clip is used: by its end both men are smiling, which is the wrong mood.
  { id: 'bello', still: 'p3-bello-form.png', w: 1365, h: 768, clip: { file: 'v3-bello-form.mp4', w: 1280, h: 720, len: 2.7 }, wide: [v(0.5, 0.5), v(0.5, 0.5, 1.02)], tall: [v(0.47, 0.5), v(0.47, 0.5, 1.03)], grade: 'before' },
  { id: 'ngozi', still: 'p4-ngozi-watch.png', w: 1792, h: 1024, wide: [v(0.5, 0.48), v(0.5, 0.46, 1.07)], tall: [v(0.52, 0.5), v(0.52, 0.5, 1.06)], grade: 'before' },
  { id: 'amaka', still: 'p5-amaka-counter.png', w: 1365, h: 768, clip: { file: 'v5-amaka-counter.mp4', w: 1920, h: 1080, len: 4.9 }, wide: [v(0.5, 0.5), v(0.52, 0.5, 1.02)], tall: [v(0.5, 0.5), v(0.52, 0.5, 1.03)], grade: 'before' },
  // 10:40: the same hall, pulling back; the question is asked over it.
  { id: 'late', still: 'p1-hall.png', w: 2016, h: 1152, wide: [v(0.42, 0.4, 1.14), v(0.46, 0.46, 1.0)], tall: [v(0.4, 0.42, 1.12), v(0.42, 0.45, 1.0)], grade: 'late' },
  { id: 'walk', still: 'have-kehinde-walks-up.png', w: 1792, h: 1024, wide: [v(0.55, 0.5), v(0.6, 0.48, 1.07)], tall: [v(0.64, 0.5), v(0.66, 0.5, 1.05)], grade: 'after' },
  // The camera is locked in this clip, so Assisa's own screen can sit on the tablet.
  { id: 'speak', still: 'p7-kehinde-speaks.png', w: 1792, h: 1024, clip: { file: 'v7-kehinde-speaks.mp4', w: 1904, h: 1088, len: 4.9 }, wide: [v(0.5, 0.5), v(0.5, 0.5)], tall: [v(0.6, 0.5), v(0.6, 0.5)], grade: 'after' },
  { id: 'form', still: 'p7-kehinde-speaks.png', w: 1792, h: 1024, wide: [v(0.5, 0.5, 1.05), v(0.5, 0.5, 1.1)], tall: [v(0.6, 0.5, 1.05), v(0.6, 0.5, 1.1)], grade: 'after', soft: true },
  { id: 'ngozi2', still: 'have-ngozi-speaks.png', w: 1668, h: 943, wide: [v(0.5, 0.5), v(0.5, 0.5)], tall: [v(0.6, 0.5), v(0.6, 0.5)], grade: 'after' },
  { id: 'bello2', still: 'p3-bello-form.png', w: 1365, h: 768, wide: [v(0.45, 0.5, 1.06), v(0.45, 0.5, 1.1)], tall: [v(0.45, 0.5, 1.04), v(0.45, 0.5, 1.08)], grade: 'after' },
  { id: 'desk', still: 'p8-amaka-desk.png', w: 1365, h: 768, wide: [v(0.4, 0.5), v(0.36, 0.5, 1.05)], tall: [v(0.3, 0.5), v(0.3, 0.5, 1.05)], grade: 'after' },
  { id: 'shop', still: 'p9-kehinde-shop.jpg', w: 1392, h: 752, wide: [v(0.55, 0.5), v(0.6, 0.48, 1.06)], tall: [v(0.58, 0.5), v(0.6, 0.5, 1.05)], grade: 'after' },
  { id: 'close', still: 'p1-hall.png', w: 2016, h: 1152, wide: [v(0.5, 0.5, 1.02), v(0.5, 0.5, 1.08)], tall: [v(0.42, 0.45, 1.02), v(0.42, 0.45, 1.08)], grade: 'after', soft: true },
]

/** When a shot begins, and when the next one takes over. */
export function span(id: ShotId): [number, number] {
  const i = SHOTS.findIndex((s) => s.id === id)
  return [T.shots[id], i + 1 < SHOTS.length ? T.shots[SHOTS[i + 1].id] : T.shots.end]
}

/** Where the picture is shown: the whole frame in the wide film; a band across the middle in the tall one. */
export const STAGE = {
  wide: { W: 1920, H: 1080, win: { x: 0, y: 0, w: 1920, h: 1080 } },
  tall: { W: 1080, H: 1920, win: { x: 0, y: 330, w: 1080, h: 900 } },
} as const

/**
 * The four corners of the tablet's glass in a picture (its own pixels: top-left, top-right,
 * bottom-right, bottom-left), so the app's screen can be fitted onto it.
 */
export const TABLET: Partial<Record<ShotId, [number, number][]>> = {
  speak: [
    [1187, 223],
    [1757, 225],
    [1702, 792],
    [1136, 680],
  ],
  ngozi2: [
    [1021, 183],
    [1489, 191],
    [1437, 670],
    [976, 573],
  ],
}
