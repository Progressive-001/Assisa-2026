// Pure updates to a request. The store applies them; nothing here touches React.
import { field, formOf } from '../../data/forms'
import type { AssistedRequest, ChatMessage, FieldValue, IdentityState } from '../../types'
import { afterIdentity, inNewLanguage, opening, reopenedStep, type Turn } from '../assistant/agent'
import { sourceLabel, withCorrection } from './fields'
import { splitTitle } from '../language/names'
import { speaking } from '../language/lines'

let messageId = 1

export function addMessages(r: AssistedRequest, from: ChatMessage['from'], texts: string[], readbackLast = false): AssistedRequest {
  if (!texts.length) return r
  const at = Date.now()
  // After the next one in this conversation too: a saved one, loaded after a reload, has its own.
  messageId = Math.max(messageId, (r.chat.at(-1)?.id ?? 0) + 1)
  const added = texts.map((text, i) => ({ id: messageId++, from, text, at, readback: readbackLast && i === texts.length - 1 ? true : undefined }))
  return { ...r, chat: [...r.chat, ...added] }
}

export function addAudit(r: AssistedRequest, actor: string, action: string, detail?: string): AssistedRequest {
  return { ...r, audit: [...r.audit, { at: Date.now(), actor, action, detail }] }
}

/** Set one field: bump the version, audit who changed it, and clear the customer's
 *  confirmation if a critical field changed after they confirmed (PRD v1.2 §8 step 5). */
export function withValue(r: AssistedRequest, key: string, given: Omit<FieldValue, 'at' | 'by'>, actor: string): AssistedRequest {
  const def = field(formOf(r), key)
  if (!def) return r // not a detail on this request's form
  const before = r.values[key]
  // A title given with the name ("Chief Nwaeze"), however it came, is kept apart from the name.
  if (key === 'customerName' && given.value) {
    const split = splitTitle(given.value)
    const title = split.title ?? given.title ?? before?.title
    given = { ...given, value: split.name, ...(title ? { title } : {}) }
  }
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
    before.verified === value.verified &&
    before.title === value.title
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
  const next = recordIdentity(r, state, ref, profile)
  return applyTurn(next, afterIdentity(state, next.values, formOf(next)))
}

/** At the desk, for a form the customer filled and confirmed at the kiosk: the check is recorded the
 *  same way, but the conversation is over, so Assisa says nothing more. A different name on the bank's
 *  record waits for the staff member to review it with the customer before the form is printed. */
export function deskIdentity(r: AssistedRequest, state: IdentityState, actor: string, ref?: string, profile?: Record<string, string>): AssistedRequest {
  let next = recordIdentity(r, state, ref, profile)
  const differs = (next.staffChecks ?? []).slice((r.staffChecks ?? []).length).find((c) => c.key === 'customerName')
  if (state === 'verified' && differs) next = { ...next, identity: { ...next.identity, state: 'needs-review', disputedName: differs.said } }
  return addAudit(next, actor, 'Checked the ID at the desk', 'The customer filled the form at the kiosk')
}

/** The bank's check, recorded: its result, the name on record and any details it returns. */
function recordIdentity(r: AssistedRequest, state: IdentityState, ref?: string, profile?: Record<string, string>): AssistedRequest {
  const label = { verified: 'Verified', 'not-verified': 'Not verified', unavailable: 'Check unavailable', 'not-checked': 'Not checked', 'needs-review': 'Needs staff review' }[state]
  let next = addAudit({ ...r, identity: { state, ref, at: Date.now() } }, 'Bank identity check (mock)', `Identity: ${label}`, ref ? `Opaque reference ${ref}` : undefined)
  if (state === 'verified') {
    // The check confirms the person. Only a name the bank's record returns is a verified name; the
    // name the customer said (maybe misheard) stays theirs, and correctable.
    const values = { ...next.values }
    const said = values.customerName?.value
    const onRecord = profile?.customerName?.trim()
    if (onRecord) {
      values.customerName = { value: onRecord, source: 'system', verified: true, checked: true, by: 'Bank records', at: Date.now() }
      next = { ...next, identity: { ...next.identity, bankName: onRecord } }
      if (said && said.toLowerCase() !== onRecord.toLowerCase()) next = { ...next, staffChecks: [...(next.staffChecks ?? []), { key: 'customerName', said, at: Date.now() }] }
    }
    for (const [key, value] of Object.entries(profile ?? {})) {
      if (key !== 'customerName' && value && !values[key]?.value && field(formOf(r), key)) values[key] = { value, source: 'system', by: 'Bank records', at: Date.now() }
    }
    if (profile) next = addAudit({ ...next, values }, 'Bank identity check (mock)', 'Details from the bank’s records', `${Object.keys(profile).length} details${onRecord ? ', including the name on record' : ''}`)
  }
  return next
}

/** The staff member has reviewed a disputed name with the customer (and corrected the form if needed). */
export function resolveIdentity(r: AssistedRequest, actor: string): AssistedRequest {
  if (r.identity.state !== 'needs-review') return r
  const next = { ...r, identity: { ...r.identity, state: 'verified' as const }, staffChecks: (r.staffChecks ?? []).filter((c) => c.key !== 'customerName') }
  return addAudit(next, actor, 'Name reviewed with the customer', `Name on the form: ${r.values.customerName?.value ?? ''}`)
}

/** "Said back and confirmed first time", "Confirmed after 1 correction", "Typed by the customer after 2 corrections". */
export function nameTries({ tries, typed }: NonNullable<Turn['nameConfirmed']>): string {
  const after = tries ? ` after ${tries} ${tries === 1 ? 'correction' : 'corrections'}` : ''
  if (typed) return `Typed by the customer${after}`
  return tries ? `Confirmed${after}` : 'Said back and confirmed first time'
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
    const known = (next.staffChecks ?? []).some((c) => c.key === check.key && c.said === check.said)
    next = addAudit({ ...next, staffChecks: known ? next.staffChecks : [...(next.staffChecks ?? []), check] }, 'Assisa assistant', 'Staff to review', `The customer disputes the ${turn.staffCheck.key === 'customerName' ? 'name' : turn.staffCheck.key} on the bank’s record`)
    if (turn.staffCheck.key === 'customerName') {
      next = { ...next, identity: { ...next.identity, state: 'needs-review', disputedName: turn.staffCheck.said ?? next.identity.disputedName, disputes: (next.identity.disputes ?? 0) + 1 } }
    }
  }
  if (turn.otherService) next = addAudit({ ...next, otherService: turn.otherService }, 'Assisa assistant', 'Customer asked for another service', turn.otherService)
  if (turn.confirm) next = addAudit({ ...next, confirmedVersion: next.version }, 'Customer', 'Confirmed the read-back', `Version ${next.version}`)
  if (turn.phase === 'closed' && next.phase !== 'closed') next = addAudit(next, 'System', 'Sent to the bank’s usual process')
  // Listening wasn't sure the words were the customer's, and they didn't answer the question (no content kept).
  if (turn.unclear) next = addAudit(next, 'Assisa assistant', 'Asked the customer to repeat', 'The speech was unclear or in another voice')
  if (turn.unclear !== undefined) next = { ...next, unclearHeard: turn.unclear }
  // How many tries the name took (never the name), to check names come out right within two tries.
  if (turn.nameConfirmed) next = addAudit(next, 'Assisa assistant', 'Name confirmed', nameTries(turn.nameConfirmed))
  next = { ...next, phase: turn.phase, asking: 'asking' in turn ? turn.asking ?? null : next.asking }
  return addMessages(next, 'assistant', turn.say, turn.readback)
}

/**
 * A change to a conversation that changes its language (the kiosk's menu): what Assisa says next is
 * in the language chosen, not only the labels around her. Before the customer has said anything she
 * greets them again in it. Part-way through she says so in one line and asks the open question
 * again in it (`inNewLanguage`), so the customer is never left with a question in the language they
 * have just left. `next` is the conversation with the change applied; it comes back as it is when
 * the language did not change.
 */
export function inLanguage(before: AssistedRequest, next: AssistedRequest): AssistedRequest {
  if ((next.language ?? 'en') === (before.language ?? 'en')) return next
  return speaking(next.language, () => {
    if (before.phase === 'greet' && !before.chat.some((m) => m.from === 'customer')) return applyTurn({ ...next, chat: [] }, opening())
    const turn = inNewLanguage(next)
    return turn ? applyTurn(next, turn) : next
  })
}

/**
 * A draft that comes back from the server has no conversation (what was said is never kept there). The
 * step it was at is rebuilt here from the request alone, as one line from Assisa (marked `restored`):
 * the open question, or the read-back card, so the customer always sees what they are asked to check
 * before they can confirm it. Anything else comes back as it is.
 */
export function reopened(r: AssistedRequest): AssistedRequest {
  if (r.status !== 'draft' || r.example || r.chat.length) return r
  return speaking(r.language, () => {
    const turn = reopenedStep(r)
    if (!turn) return r
    const next = applyTurn(r, turn)
    return { ...next, chat: next.chat.map((m) => ({ ...m, restored: true })) }
  })
}
