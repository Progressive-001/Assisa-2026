// What the branch kiosk hands the form screen (apps/form-first) when the customer picks a form
// (ui/screens/KioskFormFirst.tsx).

import { WORKFLOW } from '../../data/workflow.ts'
import { complaintHandover } from '../guest/complaintHandover.ts'
import { formFirstChoice } from '../guest/formFirst.ts'
import { formFirstDefinition } from '../guest/formFirstForm.ts'
import { workflowFor } from '../guest/formFirstWorkflow.ts'
import type { Language } from '../language/lines'

/** What the kiosk hands over when the customer picks a form. */
export type OpenedForm = { formId: string; initialForm?: unknown; language: Language }

/** A form left on the screen with no touch or key for this long is cleared, as the kiosk clears a conversation that
 *  was walked away from (the next person in the hall must never see it). Long, because a customer answering by
 *  voice touches nothing. */
export const FORM_IDLE_MS = 8 * 60_000

/** What the form screen is given for the form the customer picked at the kiosk. A form the kiosk holds is drawn from
 *  what it already knows (the complaint with no made-up situation, or another form as plain paper with its boxes); the
 *  screen's drawn bank form needs nothing. No made-up answers are ever offered to a real customer. */
export function openedFormFor(formId: string | undefined, handed: unknown, language: Language): OpenedForm {
  // Handed over already read (an upload): as it is. Otherwise from what the kiosk holds. Neither: the screen's own form.
  const held = workflowFor(formId)
  const initialForm =
    handed ??
    (!held
      ? undefined
      : held.id === WORKFLOW.id
        ? complaintHandover(null)
        : formFirstDefinition(held, [], undefined, { includeCustomerName: true, nameInParts: true, noSuggestions: true }))
  const choice = formFirstChoice(initialForm || formId === 'bank' ? formId : undefined, initialForm, language)
  return { formId: choice.formId, initialForm: choice.initialForm, language: choice.language }
}
