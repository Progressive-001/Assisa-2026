// Caps for guests trying Assisa from the public site ("Try the demo"), so visitors can't run up the
// OpenAI bill. A guest's requests carry the X-Assisa-Guest header (src/features/guest/guest.ts).
//
//   - per visitor (by IP address, as a keyed one-way code), per clock hour, for each paid service;
//   - for all guests together, per day (GUEST_DAILY_LIMIT, default 500 calls).
//
// Over a cap the server answers 429, and the app carries on without the paid service: Assisa's own
// rules instead of AI understanding, text instead of voice, the browser's listening instead of
// OpenAI's. The counts are kept in Upstash when it is connected, so restarts don't reset them
// (see counters.ts).

import { createHmac, randomBytes } from 'node:crypto'
import { memoryCounters, type Counters } from './counters.ts'

export type GuestService = 'understand' | 'tts' | 'stt'

// One full demo uses about 40 voice clips; 120 lets a visitor try twice in an hour.
const PER_HOUR: Record<GuestService, number> = { understand: 40, tts: 120, stt: 30 }
const HOUR = 60 * 60 * 1000

let counters: Counters = memoryCounters()

/** Where the counts are kept: Upstash (shared) or memory. Set once, from the environment. */
export function setCounters(next: Counters) {
  counters = next
}

// A plain hash of an IP address can be undone by trying every address (there are only about 4
// billion), so the code is made with a secret key: without it, a copy of the counts can't be turned
// back into addresses. Set once from the environment (visitorSecretFrom); until then, and on a
// laptop, a random key for this process, which is fine because memory counts end with the process.
let visitorSecret: string | Buffer = randomBytes(32)

/** The key for visitor codes (VISITOR_SECRET, else the Upstash token). Unset: the random key stays. */
export function setVisitorSecret(secret?: string) {
  if (secret) visitorSecret = secret
}

/** VISITOR_SECRET when set; otherwise the Upstash token, which every server copy shares and only the
 *  owner holds, so counts kept in Upstash still match across copies. Neither: undefined (random). */
export function visitorSecretFrom(env: Record<string, string | undefined>): string | undefined {
  return env.VISITOR_SECRET || env.UPSTASH_REDIS_REST_TOKEN || env.KV_REST_API_TOKEN || undefined
}

/** A visitor's address as a short keyed one-way code: the counts hold no personal details. */
export const visitorKey = (visitor: string) => createHmac('sha256', visitorSecret).update(visitor).digest('hex').slice(0, 16)

/** Count one guest call; false if this visitor or all guests together are over their cap. */
export async function guestAllowed(service: GuestService, visitor: string, dailyLimit: number, now = Date.now()): Promise<boolean> {
  const hour = Math.floor(now / HOUR)
  const date = new Date(now).toISOString().slice(0, 10)
  const mine = await counters.add(`assisa:guest:${service}:${visitorKey(visitor)}:${hour}`, 60 * 60)
  if (mine > PER_HOUR[service]) return false
  const everyone = await counters.add(`assisa:guest:day:${date}`, 2 * 24 * 60 * 60)
  return everyone <= dailyLimit
}

/** For tests: start counting afresh. */
export function resetGuestLimits() {
  counters = memoryCounters()
}
