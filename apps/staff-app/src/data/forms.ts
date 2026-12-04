// The forms Assisa can fill in: the built-in complaint form, plus any form an institution has
// published (uploaded, read by Assisa, and approved by staff). A request names its form by
// `workflowId`; everything that asks, checks or reads back a detail looks the form up here.
// A published form never changes (publishing again makes a new id), so a request always finds the
// exact form it started with.

import type { AssistedRequest, FieldDef, FieldValue, Workflow } from '../types.ts'
import { REVIEW_ORDER, WORKFLOW } from './workflow.ts'

const published = new Map<string, Workflow>()

/** Add the institution's published forms (loaded at sign-in). The complaint form is always there. */
export function registerForms(list: Workflow[]) {
  for (const form of list) if (form.id !== WORKFLOW.id) published.set(form.id, form)
}

/** Every form a new request may use, the complaint form first. */
export const allForms = (): Workflow[] => [WORKFLOW, ...published.values()]

/** Shown when a request's form isn't loaded (retired, or not yet fetched). It asks nothing and
 *  never falls back to the complaint form, so no detail lands on the wrong form. */
export const MISSING_FORM: Workflow = {
  id: 'missing',
  name: 'Form not available',
  summary: 'This form isn’t available on this device.',
  identityRequired: false,
  identityReason: '',
  fields: [],
}

export function formById(id: string | undefined): Workflow {
  if (!id || id === WORKFLOW.id) return WORKFLOW
  return published.get(id) ?? MISSING_FORM
}

export const formOf = (request: { workflowId?: AssistedRequest['workflowId'] }) => formById(request.workflowId)

export const isComplaint = (form: Workflow) => form.id === WORKFLOW.id

/** One detail on the form, or nothing if the form has no such detail. */
export const field = (form: Workflow, key: string): FieldDef | undefined => form.fields.find((f) => f.key === key)

/** The details Assisa asks for, in the form's order. On the complaint form the customer's own
 *  account (a long text) comes from their story instead. */
export const askOrder = (form: Workflow): string[] => form.fields.filter((f) => !(isComplaint(form) && f.kind === 'longtext')).map((f) => f.key)

/** On the complaint form the customer tells what happened when the questions reach
 *  "B. Complaint details": after every box of "A. Customer details", as on the paper form. This is
 *  the first detail of that part; their account often fills several of its boxes at once. */
export const storyBefore = (form: Workflow): string | undefined => (isComplaint(form) ? 'complaintType' : undefined)

/** The read-back card's order. */
export const reviewOrder = (form: Workflow): string[] =>
  isComplaint(form) ? REVIEW_ORDER : (form.reviewOrder ?? form.fields.map((f) => f.key)).filter((k) => field(form, k))

/** A detail asked only after a certain answer to an earlier one ("the account number", only for an
 *  account the customer has), when that answer was something else, or skipped: not needed. */
export function notNeeded(def: FieldDef, values: Record<string, FieldValue | undefined>): boolean {
  if (!def.when) return false
  const v = values[def.when.key]
  // "Filled": the row before was left empty, or never reached, so this one is not needed.
  if (def.when.filled) return !v || !!v.skipped || !v.value.trim()
  if (!v || def.when.is === undefined) return false
  if (v.skipped || !v.value) return true
  const plain = (s: string) => ` ${s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()} `
  return !plain(v.value).includes(plain(def.when.is))
}
