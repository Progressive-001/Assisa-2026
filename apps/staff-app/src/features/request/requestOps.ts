// Pure updates to a request. The store applies them; nothing here touches React.
import { fieldDef } from '../../data/workflow'
import type { AssistedRequest, ChatMessage, FieldValue } from '../../types'
import type { Turn } from '../assistant/agent'
import { sourceLabel, withCorrection } from './fields'

let messageId = 1

export function addMessages(r: AssistedRequest, from: ChatMessage['from'], texts: string[], readbackLast = false): AssistedRequest {
  if (!texts.length) return r
  const at = Date.now()
  const added = texts.map((text, i) => ({ id: messageId++, from, text, at, readback: readbackLast && i === texts.length - 1 ? true : undefined }))
  return { ...r, chat: [...r.chat, ...added] }
}

export function addAudit(r: AssistedRequest, actor: string, action: string, detail?: string): AssistedRequest {
  return { ...r, audit: [...r.audit, { at: Date.now(), actor, action, detail }] }
}

/** Set one field: bump the version, audit who changed it, and clear the customer's
 *  confirmation if a critical field changed after they confirmed (PRD v1.2 §8 step 5). */
export function withValue(r: AssistedRequest, key: string, given: Omit<FieldValue, 'at' | 'by'>, actor: string): AssistedRequest {
  const def = fieldDef(key)
  const before = r.values[key]
  const value = withCorrection(def, before, given)
  const same =
    before &&
    before.value === value.value &&
    before.source === value.source &&
    before.checked === value.checked &&
    before.skipped === value.skipped &&
    before.confidence === value.confidence &&
    before.heard === value.heard &&
    before.corrected === value.corrected
  if (same) return r
  let next: AssistedRequest = {
    ...r,
    values: { ...r.values, [key]: { ...value, by: actor, at: Date.now() } },
    version: r.version + 1,
  }
  next = addAudit(next, actor, value.checked && before?.value === value.value ? `Checked ${def.label} with the customer` : `${before ? 'Changed' : 'Set'} ${def.label}`, sourceLabel(value.source))
  // Any change after the customer confirmed means they must confirm again: they confirm the whole
  // form that will be sent or signed, not just its critical fields (stricter than PRD v1.2 §8 step 5).
  if (r.confirmedVersion !== null) {
    next = addAudit({ ...next, confirmedVersion: null }, 'System', 'Customer confirmation cleared', `${def.label} changed after confirmation`)
  }
  return next
}

/** Apply one turn of the conversation. */
export function applyTurn(r: AssistedRequest, turn: Turn): AssistedRequest {
  let next = r
  if (turn.customerText !== undefined) next = addMessages(next, 'customer', [turn.customerText])
  if (turn.removed) {
    next = addAudit({ ...next, quarantined: next.quarantined + turn.removed.count }, 'System', 'Removed sensitive values before processing', `${turn.removed.count} × ${turn.removed.kinds.join(', ')}`)
  }
  if (turn.notice) {
    const label = { 'voice-or-text': 'Speak', 'text-touch': 'Type or tap', 'staff-assisted': 'Staff fills it in' }[turn.notice]
    next = addAudit({ ...next, notice: { choice: turn.notice, at: Date.now() } }, 'Customer', 'Heard the notice and chose', label)
  }
  for (const u of turn.values ?? []) {
    next = withValue(next, u.key, u.value, u.value.source === 'ai-inferred' ? 'Assisa assistant' : 'Customer')
  }
  if (turn.narrative !== undefined) next = { ...next, narrative: turn.narrative }
  if (turn.otherService) next = addAudit({ ...next, otherService: turn.otherService }, 'Assisa assistant', 'Customer asked for another service', turn.otherService)
  if (turn.confirm) next = addAudit({ ...next, confirmedVersion: next.version }, 'Customer', 'Confirmed the read-back', `Version ${next.version}`)
  if (turn.phase === 'closed' && next.phase !== 'closed') next = addAudit(next, 'System', 'Sent to the bank’s usual process')
  next = { ...next, phase: turn.phase, asking: 'asking' in turn ? turn.asking ?? null : next.asking }
  return addMessages(next, 'assistant', turn.say, turn.readback)
}
