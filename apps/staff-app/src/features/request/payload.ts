// What goes to the bank: every detail's exact value, as given and confirmed. Masking for the screen
// or the voice (answers.ts `present`) never touches these values.
import { WORKFLOW } from '../../data/workflow'
import type { AssistedRequest } from '../../types'

export function submissionPayload(request: Pick<AssistedRequest, 'values'>): Record<string, string> {
  const out: Record<string, string> = {}
  for (const f of WORKFLOW.fields) {
    const v = request.values[f.key]
    out[f.key] = v && !v.skipped ? v.value : ''
  }
  return out
}
