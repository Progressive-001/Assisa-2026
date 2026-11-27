// Which of a customer's details "Read it to me" reads: the ones a customer who can't read needs to
// hear, as the screen shows them. On the read-back, all of them, in the card's order; at any other
// moment, the ones she has just noted (the latest turn's).
//
// Read: the name (spelled), the account number, phone number and transaction reference (their last
// four), the email (only the part the screen shows), the amount and the date. The home address is
// never read: she says to ask a member of staff. Choices and the customer's own story are not read
// (they are her words or theirs, said aloud already, not private details on the screen).

import { present } from '../../assistant/answers'
import { readbackCard } from '../../assistant/agent'
import type { AssistedRequest, FieldDef, Workflow } from '../../../types'
import type { Detail, DetailKind } from './join'

const KINDS: Partial<Record<FieldDef['kind'], DetailKind>> = { phone: 'phone', account: 'account', reference: 'reference', money: 'amount', date: 'date', email: 'email', address: 'address' }

/** The customer's own name, on any form ("Customer name", "Full name"), not someone else's. */
const isOwnName = (def: FieldDef) => def.key === 'customerName' || (def.kind === 'text' && /^(customer|full|your)?\s*name$/i.test(def.label.trim()))

/** A field's detail, as it is read: nothing for a field that isn't read, or has no answer. */
export function detailOf(def: FieldDef, request: Pick<AssistedRequest, 'values'>): Detail | undefined {
  const v = request.values[def.key]
  if (!v?.value || v.skipped) return undefined
  const kind = isOwnName(def) ? 'name' : KINDS[def.kind]
  if (!kind) return undefined
  return { kind, value: v.value, ...(kind === 'email' ? { shown: present(def, v.value).display } : {}) }
}

/** Every detail on the read-back card, in its order. */
export function cardDetails(request: Pick<AssistedRequest, 'values'>, form: Workflow): Detail[] {
  return readbackCard(request.values, form)
    .map((row) => form.fields.find((f) => f.key === row.key))
    .flatMap((def) => (def ? [detailOf(def, request)] : []))
    .filter((d): d is Detail => !!d)
}

/** The details noted last (in the same turn: within a couple of seconds of the newest). */
export function latestDetails(request: Pick<AssistedRequest, 'values'>, form: Workflow): Detail[] {
  const read = form.fields.flatMap((def) => {
    const d = detailOf(def, request)
    return d ? [{ d, at: request.values[def.key].at ?? 0 }] : []
  })
  const newest = Math.max(0, ...read.map((r) => r.at))
  return read.filter((r) => newest - r.at <= 2000).map((r) => r.d)
}
