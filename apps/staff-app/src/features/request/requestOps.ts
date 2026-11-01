// Pure updates to a request. The store applies them; nothing here touches React.
import { fieldDef } from '../../data/workflow'
import type { AssistedRequest, ChatMessage, FieldValue, IdentityState } from '../../types'
import { afterIdentity, type Turn } from '../assistant/agent'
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
  // A staff change to a verified detail stays verified: staff checked it against the bank's record.
  const value = withCorrection(def, before, before?.verified && given.source === 'staff' ? { ...given, verified: true } : given)
  const same =
    before &&
    before.value === value.value &&
    before.source === value.source &&
    before.checked === value.checked &&
    before.skipped === value.skipped &&
    before.confidence === value.confidence &&
    before.heard === value.heard &&
    before.corrected === value.corrected &&
    before.verified === value.verified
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

/** The bank's identity check. Verified: the name is confirmed against the bank's record (a later,
 *  different name from the customer goes to staff, never into the form), and any details the bank's
 *  approved integration returns (`profile`) are filled in to be confirmed, not asked for again.
 *  The demo check returns no profile: there is no bank integration yet. */
export function applyIdentity(r: AssistedRequest, state: IdentityState, ref?: string, profile?: Record<string, string>): AssistedRequest {
  const label = { verified: 'Verified', 'not-verified': 'Not verified', unavailable: 'Check unavailable', 'not-checked': 'Not checked' }[state]
  let next = addAudit({ ...r, identity: { state, ref, at: Date.now() } }, 'Bank identity check (mock)', `Identity: ${label}`, ref ? `Opaque reference ${ref}` : undefined)
  if (state === 'verified') {
    const values = { ...next.values }
    const said = values.customerName?.value
    const onRecord = profile?.customerName
    if (onRecord || said) values.customerName = { ...(values.customerName ?? { source: 'system' as const }), value: onRecord ?? said!, source: onRecord ? 'system' : values.customerName!.source, verified: true, checked: true, at: Date.now() }
    for (const [key, value] of Object.entries(profile ?? {})) {
      if (key !== 'customerName' && value && !values[key]?.value) values[key] = { value, source: 'system', by: 'Bank records', at: Date.now() }
    }
    next = addAudit({ ...next, values }, 'Bank identity check (mock)', 'Name confirmed against the bank’s record', profile ? `${Object.keys(profile).length} details from the bank’s records` : undefined)
    if (onRecord && said && onRecord.toLowerCase() !== said.toLowerCase()) {
      next = { ...next, staffChecks: [...(next.staffChecks ?? []), { key: 'customerName', said, at: Date.now() }] }
    }
  }
  return applyTurn(next, afterIdentity(state, next.values))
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
  if (turn.staffCheck) {
    const check = { ...turn.staffCheck, at: Date.now() }
    next = addAudit({ ...next, staffChecks: [...(next.staffChecks ?? []), check] }, 'Assisa assistant', 'Staff to check', `${turn.staffCheck.key} differs from the bank-verified value`)
  }
  if (turn.otherService) next = addAudit({ ...next, otherService: turn.otherService }, 'Assisa assistant', 'Customer asked for another service', turn.otherService)
  if (turn.confirm) next = addAudit({ ...next, confirmedVersion: next.version }, 'Customer', 'Confirmed the read-back', `Version ${next.version}`)
  if (turn.phase === 'closed' && next.phase !== 'closed') next = addAudit(next, 'System', 'Sent to the bank’s usual process')
  next = { ...next, phase: turn.phase, asking: 'asking' in turn ? turn.asking ?? null : next.asking }
  return addMessages(next, 'assistant', turn.say, turn.readback)
}
