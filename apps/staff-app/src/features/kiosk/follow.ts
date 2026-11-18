import type { FieldValue } from '../../types'

/*
 * On a phone the form and the conversation take turns on the screen. When an answer lands in a box,
 * the screen turns to the paper and shows that box with the answer in it, then turns back. These
 * are the decisions behind it, kept apart from the screen so they can be checked on their own:
 * which boxes were just written, which one to show, and how long to stay on the paper.
 */

/** What each box holds, as text: enough to tell when one changes. */
export type Snapshot = Record<string, string>

/** A box the customer chose to leave out still changes on the paper ("Not provided"). */
const SKIPPED = '\u0000skipped'

export function snapshotOf(values: Record<string, FieldValue | undefined>): Snapshot {
  const out: Snapshot = {}
  for (const [key, v] of Object.entries(values)) {
    if (!v) continue
    const text = v.skipped ? SKIPPED : String(v.value ?? '')
    if (text) out[key] = text
  }
  return out
}

/**
 * The boxes written between two snapshots: a new value, a changed one (a correction to an earlier
 * box counts the same), or one left out. A box that was emptied is not shown — there is nothing in
 * it to see. In `order` (the form's own), with any key it does not know after the rest.
 */
export function writtenKeys(before: Snapshot, now: Snapshot, order: readonly string[] = []): string[] {
  const keys = Object.keys(now).filter((k) => now[k] !== before[k])
  const at = (k: string) => {
    const i = order.indexOf(k)
    return i === -1 ? order.length : i
  }
  return keys.sort((a, b) => at(a) - at(b))
}

/** The first of the written boxes as the form lays them out (`order`: its boxes, top to bottom). */
export function firstWritten(written: readonly string[], order: readonly string[]): string | undefined {
  return order.find((k) => written.includes(k)) ?? written[0]
}

/** How long the paper stays up: long enough to read what was written, a little longer for a long answer. */
export const HOLD_MS = 2600
export const HOLD_MAX_MS = 4500
export function paperHoldMs(texts: readonly string[]): number {
  const chars = texts.reduce((n, t) => n + t.length, 0)
  return Math.min(HOLD_MAX_MS, HOLD_MS + Math.max(0, chars - 24) * 22)
}

/**
 * Where the paper's window should be scrolled to put a box in its middle (`top` and `height` of the
 * box relative to the window's own top, the window's `scrollTop` and `height`). A box taller than the
 * window starts near its top instead, so its first line is read first. Never past either end.
 */
export function centreScroll(box: { top: number; height: number }, view: { scrollTop: number; height: number; scrollHeight: number }): number {
  const margin = 16
  const offset = box.height > view.height - margin * 2 ? margin : (view.height - box.height) / 2
  const top = view.scrollTop + box.top - offset
  return Math.max(0, Math.min(Math.round(top), Math.max(0, view.scrollHeight - view.height)))
}

/** Already near enough the middle to leave alone (no small nudges under the reader's eye). */
export function nearCentre(box: { top: number; height: number }, view: { height: number }): boolean {
  if (box.top < 0 || box.top + box.height > view.height) return false
  const off = Math.abs(box.top + box.height / 2 - view.height / 2)
  return off <= view.height * 0.12
}
