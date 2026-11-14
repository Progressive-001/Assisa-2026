// The bank's own forms in "Try the demo": the ones staff uploaded and published (or the example
// form when there are none), offered beside the complaint so a visitor can fill one in by talking.
// Fetched once a visit from the public list (server/demoForms.ts); blank forms hold nothing personal.
import { useSyncExternalStore } from 'react'
import { askOrder, isComplaint, registerForms } from '../../data/forms'
import type { Workflow } from '../../types'
import { GUEST_LIMITS } from './guest'

type State = { forms: Workflow[]; example: boolean }
let state: State = { forms: [], example: false }
let asked = false
const listeners = new Set<() => void>()

/** Fetch the demo's forms (once). Without them the demo still has the complaint. */
export function loadDemoForms() {
  if (asked) return
  asked = true
  void fetch('/api/demo/forms', { cache: 'no-store' })
    .then((res) => (res.ok ? (res.json() as Promise<Partial<State>>) : Promise.reject(new Error(String(res.status)))))
    .then((got) => {
      const forms = (got.forms ?? []).filter((f) => f?.id && Array.isArray(f.fields) && f.fields.length)
      // Known to the engine, so a conversation on one finds its questions.
      registerForms(forms)
      state = { forms, example: !!got.example }
      for (const l of listeners) l()
    })
    .catch(() => {
      // Try again on the next visit.
      asked = false
    })
}

export function useDemoForms(): State {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => state,
    () => state,
  )
}

/** Where a demo form's page image is (page `n`, from 1). */
export const demoPagePath = (formId: string, n: number) => `/api/demo/forms/${encodeURIComponent(formId)}/pages/${n}`

/** How many questions Assisa asks on a form. */
export const questionsIn = (form: Workflow) => askOrder(form).filter((k) => form.fields.find((f) => f.key === k)?.route !== 'staff-only').length

/** The demo's limits for a form: the usual 5 minutes and 15 messages, and for a longer form enough
 *  to answer every question (never more than 30 messages, or 10 minutes). */
export function limitsFor(form: Workflow | undefined): { messages: number; ms: number } {
  const usual = { messages: GUEST_LIMITS.messages, ms: GUEST_LIMITS.minutes * 60_000 }
  // The complaint is told as a story, not question by question: the usual limits.
  if (!form || isComplaint(form)) return usual
  const messages = Math.min(30, Math.max(usual.messages, questionsIn(form) + 6))
  return messages === usual.messages ? usual : { messages, ms: Math.min(10, Math.ceil(messages / 3)) * 60_000 }
}

/** A made-up person for a form's questions: the name, phone and address to tap as answers. */
export const DEMO_PERSON = [
  { label: 'Name', value: 'Kehinde Ogundeyi' },
  { label: 'Phone', value: '0803 123 4567' },
  { label: 'Address', value: '12 Allen Avenue, Ikeja, Lagos' },
] as const
