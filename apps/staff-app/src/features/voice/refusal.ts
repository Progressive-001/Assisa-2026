import { createStore } from './modelStatus'

// Why a voice service said "too many requests" (HTTP 429). A 429 can mean three quite different
// things, and only one of them is about credit. This is for staff only: customers never see
// providers, credit or limits; if the voice pauses, Assisa's messages simply appear as text.

export type Refusal = 'demo' | 'credit' | 'busy'

/** `detail`: the server's explanation (its own, or the provider's error text). */
export function refusalOf(detail: string | undefined): Refusal {
  const d = detail ?? ''
  // The guest demo's own caps (server/guestLimits.ts): nothing to do with OpenAI.
  if (/guest limit/i.test(d)) return 'demo'
  // OpenAI's "insufficient_quota": the account's credit or budget has run out.
  if (/insufficient_quota|exceeded your current quota|billing/i.test(d)) return 'credit'
  // Otherwise a rate limit: too many requests in a short time. It passes by itself.
  return 'busy'
}

/** For staff: why the service refused, in a few words. */
export const REFUSED_SHORT: Record<Refusal, string> = {
  demo: 'Paused: the demo’s hourly limit was reached.',
  credit: 'Refused: the OpenAI credit has run out.',
  busy: 'Refused just now: too many requests (rate limit).',
}

/** Why OpenAI listening last stopped (for the staff panel), or null while it works. */
export const listeningPause = createStore<Refusal | 'not-set-up' | null>(null)
