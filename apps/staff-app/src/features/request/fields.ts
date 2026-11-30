import { LOW_CONFIDENCE } from '../../data/workflow'
import { formOf, notNeeded } from '../../data/forms'
import type { AssistedRequest, FieldDef, FieldValue } from '../../types'
import { formatDate, formatMoney } from '../../lib/format'

export const sourceLabel = (source: FieldValue['source']) =>
  ({ customer: 'Customer said', 'ai-inferred': 'Assisa understood', staff: 'Staff entered', system: 'System' })[source]

/** Where a detail stands, in words (never a percentage: how sure listening was is not a number
 *  anyone can act on). Confirmed: checked with the customer, or the whole form confirmed. */
export type FieldState = 'Captured' | 'Needs confirmation' | 'Confirmed' | 'Corrected' | 'Missing'
export function fieldState(v: FieldValue | undefined, request?: Pick<AssistedRequest, 'version' | 'confirmedVersion'>): FieldState {
  if (!v || (v.value === '' && !v.skipped)) return 'Missing'
  if (request && request.confirmedVersion !== null && request.confirmedVersion === request.version) return 'Confirmed'
  if (v.corrected) return 'Corrected'
  if (v.checked) return 'Confirmed'
  if (v.source === 'ai-inferred') return 'Needs confirmation'
  return 'Captured'
}

/** A field value as people read it: ₦50,000, Thu 29 Oct 2026, 0803 123 4567. */
export const display = (def: FieldDef, v?: FieldValue) => {
  if (v?.skipped) return 'Not provided'
  if (!v || v.value === '') return ''
  if (def.kind === 'money') return formatMoney(v.value)
  if (def.kind === 'date') return formatDate(v.value)
  return v.value
}

/** Mark a critical detail that changed after it was first given, so the read-back asks the
 *  customer to confirm it explicitly. Ordinary details are just acknowledged. */
export function withCorrection<V extends Omit<FieldValue, 'at' | 'by'>>(def: FieldDef, before: FieldValue | undefined, value: V): V & { corrected?: boolean } {
  const changed = !!before?.value && !!value.value && !value.skipped && before.value !== value.value
  const kept = !!before?.corrected && before.value === value.value
  return def.critical && (changed || kept || value.corrected) ? { ...value, corrected: true } : value
}

/** A critical value the AI was unsure about, not yet checked with the customer. */
export const needsCheck = (def: FieldDef, v?: FieldValue) =>
  !!v && v.source === 'ai-inferred' && (v.confidence ?? 1) < LOW_CONFIDENCE && !v.checked && (def.critical || v.confidence === 0)

/** What stops a request going to the customer for confirmation. */
export function blockers(request: AssistedRequest) {
  const { fields } = formOf(request)
  const missing = fields.filter((f) => f.required && !request.values[f.key]?.value && !notNeeded(f, request.values))
  const unsure = fields.filter((f) => needsCheck(f, request.values[f.key]))
  return { missing, unsure }
}

/** Opaque, non-identifying reference for the mock identity check. */
export const opaqueRef = () => `IDV-mock-${Math.random().toString(36).slice(2, 8)}`

/** Wall-clock time, for event handlers. */
export const now = () => Date.now()
