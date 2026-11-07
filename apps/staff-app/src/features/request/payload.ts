// What goes to the bank: every detail's exact value, as given and confirmed. Masking for the screen
// or the voice (answers.ts `present`) never touches these values.
import { formOf } from '../../data/forms'
import type { AssistedRequest } from '../../types'

export function submissionPayload(request: Pick<AssistedRequest, 'values'> & { workflowId?: string }): Record<string, string> {
  const out: Record<string, string> = {}
  for (const f of formOf(request).fields) {
    const v = request.values[f.key]
    out[f.key] = v && !v.skipped ? v.value : ''
  }
  return out
}
