import { LOW_CONFIDENCE, WORKFLOW } from '../../data/workflow'
import type { AssistedRequest, FieldDef, FieldValue } from '../../types'
import { describe } from '../assistant/understand'

export const sourceLabel = (source: FieldValue['source']) =>
  ({ customer: 'Customer said', 'ai-inferred': 'AI inferred', staff: 'Staff entered', system: 'System' })[source]

/** A field value as people read it: ₦50,000, Thu 29 Oct 2026, 0803 123 4567. */
export const display = (def: FieldDef, v?: FieldValue) => {
  if (v?.skipped) return 'Not provided'
  if (!v || v.value === '') return ''
  return describe(def.key, v.value)
}

/** A critical value the AI was unsure about, not yet checked with the customer. */
export const needsCheck = (def: FieldDef, v?: FieldValue) =>
  !!v && def.critical && v.source === 'ai-inferred' && (v.confidence ?? 1) < LOW_CONFIDENCE && !v.checked

/** What stops a request going to the customer for confirmation. */
export function blockers(request: AssistedRequest) {
  const missing = WORKFLOW.fields.filter((f) => f.required && !request.values[f.key]?.value)
  const unsure = WORKFLOW.fields.filter((f) => needsCheck(f, request.values[f.key]))
  return { missing, unsure }
}

/** Opaque, non-identifying reference for the mock identity check. */
export const opaqueRef = () => `IDV-mock-${Math.random().toString(36).slice(2, 8)}`

/** Wall-clock time, for event handlers. */
export const now = () => Date.now()
