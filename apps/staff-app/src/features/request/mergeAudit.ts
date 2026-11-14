// A request's audit trail only ever grows, and two places add to it: the screen (what happened in the
// conversation) and the server (a decision made from anywhere, server/cases.ts). Merging keeps every
// line from both, each once, so a decision written by the server is never lost to a screen that
// hadn't seen it yet.

import type { AuditEvent } from '../../types.ts'

const keyOf = (e: AuditEvent) => `${e.at}|${e.actor}|${e.action}`

/** `mine`, with the lines only `theirs` has added, in time order. `mine` itself when nothing is new. */
export function mergeAudit(mine: AuditEvent[], theirs: readonly AuditEvent[] | undefined): AuditEvent[] {
  if (!theirs?.length) return mine
  const seen = new Set(mine.map(keyOf))
  const extra = theirs.filter((e) => !seen.has(keyOf(e)))
  if (!extra.length) return mine
  return [...mine, ...extra].sort((a, b) => a.at - b.at)
}
