// The form the visitor chose, as the kiosk holds it, for reading their answers and for the request the
// staff side shows: the complaint (drawn, with its boxes), the example form, or the form it read from
// the visitor's own upload. Nothing for a form it does not hold.

import { COMPLAINT_FORM } from '../../data/complaintForm.ts'
import { formById, MISSING_FORM, registerForms } from '../../data/forms.ts'
import { SAMPLE_FORM } from '../../data/sampleForm.ts'
import { WORKFLOW } from '../../data/workflow.ts'
import type { Workflow } from '../../types.ts'

export function workflowFor(formId: string | null | undefined): Workflow | undefined {
  if (!formId || formId === 'bank') return undefined
  if (formId === WORKFLOW.id) return COMPLAINT_FORM
  // The example form is in the app itself: a request made from it must find its details. Its first
  // page says "write clearly in CAPITAL LETTERS", so names are written that way.
  if (formId === SAMPLE_FORM.id) {
    registerForms([SAMPLE_FORM])
    return { ...SAMPLE_FORM, capitalLetters: true }
  }
  const held = formById(formId)
  return held === MISSING_FORM ? undefined : held
}
