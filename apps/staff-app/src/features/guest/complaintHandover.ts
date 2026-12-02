// The complaint form, handed to the form-first screen: "A money problem" opens the transaction
// complaint form drawn on A4 (data/complaintForm.ts), with the chosen made-up situation's details
// offered as the answers on each question, the way the account opening form offers its own.

import { COMPLAINT_FORM, COMPLAINT_PAGES, complaintSuggestions } from '../../data/complaintForm.ts'
import type { Scenario } from './scenarios.ts'
import { formFirstDefinition, type ScreenForm } from './formFirstForm.ts'

/** `scenario`: the situation they chose; null for "use my own words" (the form's usual made-up answers). */
export function complaintHandover(scenario: Scenario | null): ScreenForm {
  const drawings = COMPLAINT_PAGES.map((page) => ({ kind: 'svg' as const, svg: page.svg }))
  return formFirstDefinition(COMPLAINT_FORM, drawings, undefined, {
    includeCustomerName: true,
    suggestions: complaintSuggestions(scenario),
    // Their own words: no question offers an answer to tap.
    noSuggestions: scenario === null,
  })
}
