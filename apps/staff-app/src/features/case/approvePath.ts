// A one-tap approval link opens /approve/<token> on this site: the supervisor's phone page.

import type { Staff } from '../../types'
import { CaseError, linkSummary, type DecisionRefusal, type LinkSummary } from './casesApi'

const here = () => (typeof window === 'undefined' ? '' : window.location.pathname)

export const isApprovePath = (path = here()) => /\/approve\/[^/]+\/?$/i.test(path)

/** The link's token, from the path ("" when there is none). */
export const approveToken = (path = here()) => decodeURIComponent(path.match(/\/approve\/([^/]+)\/?$/i)?.[1] ?? '')

/** The link as a full address, for copying. */
export const absoluteLink = (url: string, origin = typeof window === 'undefined' ? 'http://localhost' : window.location.origin) => new URL(url, origin).href

/** Where the page is: reading the link, showing what it's for, decided, refused, or unreachable. */
export type LinkState =
  | { kind: 'loading' }
  | { kind: 'summary'; summary: LinkSummary }
  | { kind: 'done'; decision: 'approve' | 'decline'; summary: LinkSummary }
  | { kind: 'refused'; refusal: DecisionRefusal }
  | { kind: 'offline' }

/** Reads what the link is for. */
export async function loadLink(staff: Staff, token: string): Promise<LinkState> {
  if (!token) return { kind: 'refused', refusal: 'link-not-valid' }
  try {
    const got = await linkSummary(staff, token)
    return 'refusal' in got ? { kind: 'refused', refusal: got.refusal } : { kind: 'summary', summary: got }
  } catch (e) {
    // No such link (or no longer its case): a link that can't be used. Anything else: try again.
    const gone = e instanceof CaseError && (e.status === 400 || e.status === 404 || e.status === 410)
    return gone ? { kind: 'refused', refusal: 'link-not-valid' } : { kind: 'offline' }
  }
}
