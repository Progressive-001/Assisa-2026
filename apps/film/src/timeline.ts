// Every beat of the teaser, in one place. Changing a beat's timing is a one-line edit here; every
// scene reads its window from it. (The film has its own clock: src/film/clock.ts.)

export const FPS = 30
const s = (seconds: number) => Math.round(seconds * FPS)

export type Beat = { from: number; to: number }
const beat = (from: number, to: number): Beat => ({ from: s(from), to: s(to) })

/** The 15-second teaser (social media, and the website's hero). */
export const TEASER = {
  duration: s(15),
  hover: beat(0, 1.3),
  borrow: beat(1.3, 2.6),
  scratch: beat(2.6, 4),
  spark: beat(4, 6),
  lift: beat(6, 7),
  fill: beat(7, 12),
  brand: beat(12, 15),
} as const

/** 0 → 1 across a window of frames (clamped), for easing a beat's own progress. */
export const progress = (frame: number, b: Beat) => Math.min(1, Math.max(0, (frame - b.from) / Math.max(1, b.to - b.from)))
