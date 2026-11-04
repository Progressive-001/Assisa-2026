// Caps for guests trying Assisa from the public site ("Try the demo"), so visitors can't run up the
// OpenAI bill. A guest's requests carry the X-Assisa-Guest header (src/features/guest/guest.ts).
//
//   - per visitor (by IP address), per hour, for each paid service;
//   - for all guests together, per day (GUEST_DAILY_LIMIT, default 500 calls).
//
// Over a cap the server answers 429, and the app carries on without the paid service: Assisa's own
// rules instead of AI understanding, text instead of voice, the browser's listening instead of
// OpenAI's. Counters live in memory: a restart clears them. A production backend needs the same caps
// in shared storage, plus sign-in for staff.

export type GuestService = 'understand' | 'tts' | 'stt'

// One full demo uses about 40 voice clips; 120 lets a visitor try twice in an hour.
const PER_HOUR: Record<GuestService, number> = { understand: 40, tts: 120, stt: 30 }
const HOUR = 60 * 60 * 1000

const perVisitor = new Map<string, { since: number; count: number }>()
let today = { date: '', count: 0 }

/** Count one guest call; false if this visitor or all guests together are over their cap. */
export function guestAllowed(service: GuestService, visitor: string, dailyLimit: number, now = Date.now()): boolean {
  const date = new Date(now).toISOString().slice(0, 10)
  if (today.date !== date) today = { date, count: 0 }
  if (today.count >= dailyLimit) return false

  const key = `${visitor}|${service}`
  const seen = perVisitor.get(key)
  const window = seen && now - seen.since < HOUR ? seen : { since: now, count: 0 }
  if (window.count >= PER_HOUR[service]) return false

  perVisitor.set(key, { since: window.since, count: window.count + 1 })
  today.count += 1
  // Keep the map small: forget visitors whose hour is over.
  if (perVisitor.size > 5000) for (const [k, v] of perVisitor) if (now - v.since >= HOUR) perVisitor.delete(k)
  return true
}

/** For tests: start counting afresh. */
export function resetGuestLimits() {
  perVisitor.clear()
  today = { date: '', count: 0 }
}
