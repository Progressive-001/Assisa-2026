// Every beat of both cuts, in one place (docs/private/plans/Explainer_Film_and_Hero_Plan.md, script
// version 1). Changing a beat's timing is a one-line edit here; every scene reads its window from it.

export const FPS = 30
const s = (seconds: number) => Math.round(seconds * FPS)

export type Beat = { from: number; to: number }
const beat = (from: number, to: number): Beat => ({ from: s(from), to: s(to) })

/** The 60-second explainer (for banks). */
export const EXPLAINER = {
  duration: s(60),
  // The real branch: a fast montage of the everyday struggle.
  hover: beat(0, 1),
  borrow: beat(1, 2),
  help: beat(2, 3),
  scratch: beat(3, 4),
  queue: beat(4, 6),
  spark: beat(6, 9),
  // The turning point: the form lifts off the real counter into Assisa's world.
  lift: beat(9, 11),
  // Assisa's world.
  name: beat(11, 20),
  story: beat(20, 28),
  readback: beat(28, 36),
  bank: beat(36, 48),
  settle: beat(48, 56),
  brand: beat(56, 60),
} as const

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
