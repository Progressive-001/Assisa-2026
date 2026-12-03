// A request's audit trail only ever grows, and two places add to it: the screen (what happened in the
// conversation) and the server (a decision made from anywhere, server/cases.ts). Merging keeps every
// line from both, each once, so a decision written by the server is never lost to a screen that
// hadn't seen it yet.

import type { AuditEvent } from '../../types.ts'

/** What makes a line itself: when and what. Not who: the server writes the name of whoever was signed
 *  in (server/requests.ts), so the same line can read differently on a screen that hasn't caught up
 *  yet. Not its detail either: the server never keeps a screen's detail (server/conversation.ts), so
 *  the line a screen sent and the line the server holds are the same line. */
export const auditKey = (e: Pick<AuditEvent, 'at' | 'action'>) => `${e.at}|${e.action}`
const keyOf = auditKey

/** `mine`, with the lines only `theirs` has added, in time order. `mine` itself when nothing is new. */
export function mergeAudit(mine: AuditEvent[], theirs: readonly AuditEvent[] | undefined): AuditEvent[] {
  if (!theirs?.length) return mine
  const seen = new Set(mine.map(keyOf))
  const extra = theirs.filter((e) => !seen.has(keyOf(e)))
  if (!extra.length) return mine
  return [...mine, ...extra].sort((a, b) => a.at - b.at)
}
