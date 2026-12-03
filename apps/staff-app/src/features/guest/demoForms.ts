// The bank's own forms in "Try the demo": the ones staff uploaded and published (or the example
// form when there are none), offered beside the complaint so a visitor can fill one in by talking.
// Fetched once a visit from the public list (server/demoForms.ts); blank forms hold nothing personal.
import { useSyncExternalStore } from 'react'
import { askOrder, isComplaint, registerForms } from '../../data/forms'
import type { Workflow } from '../../types'
import { placedOnPages } from '../forms/place'
import { GUEST_LIMITS, guestHeaders } from './guest'

type State = { forms: Workflow[] }
let state: State = { forms: [] }
let asked = false
const listeners = new Set<() => void>()

/** Fetch the demo's forms (once). Without them the demo still has the complaint. */
export function loadDemoForms() {
  if (asked) return
  asked = true
  void fetch('/api/demo/forms')
    .then((res) => (res.ok ? (res.json() as Promise<Partial<State>>) : Promise.reject(new Error(String(res.status)))))
    .then((got) => {
      const forms = (got.forms ?? []).filter((f) => f?.id && Array.isArray(f.fields) && f.fields.length)
      // Known to the engine, so a conversation on one finds its questions.
      registerForms(forms)
      state = { forms }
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

/** How many questions Assisa asks on a form: a name printed in parts (surname, first name, other names) is
 *  asked part by part, so it counts once per part, as the form screen and her introduction count it. */
export const questionsIn = (form: Workflow) =>
  askOrder(form).reduce((count, k) => {
    const field = form.fields.find((f) => f.key === k)
    if (!field || field.route === 'staff-only') return count
    const parts = field.key === 'customerName' ? field.place?.parts?.length ?? 0 : 0
    return count + (parts > 1 ? parts : 1)
  }, 0)

/** The demo's limits for a form: the usual allowance of answers, and for a longer form of the
 *  bank's own enough to answer every question (never more than 40). The time figure is only the
 *  forgotten-tab backstop, so it is the same generous idle window for every form. */
export function limitsFor(form: Workflow | undefined): { messages: number; ms: number } {
  const usual = { messages: GUEST_LIMITS.messages, ms: GUEST_LIMITS.idleMinutes * 60_000 }
  // The complaint is told as a story, not question by question: the usual limits.
  if (!form || isComplaint(form)) return usual
  const messages = Math.min(40, Math.max(usual.messages, questionsIn(form) + 6))
  return messages === usual.messages ? usual : { messages, ms: usual.ms }
}

/** A made-up person for a form's questions: the name, phone and address to tap as answers. */
export const DEMO_PERSON = [
  { label: 'Name', value: 'Kehinde Ogundeyi' },
  { label: 'Phone', value: '0803 123 4567' },
  { label: 'Address', value: '12 Allen Avenue, Ikeja, Lagos' },
] as const

// ── A visitor's own form ──
// The demo's promise is that any form a bank has is filled in by talking. A visitor who wants to
// test that with their own document drops it here: Assisa reads it, and it goes in the tiles like
// the example. It is read once a day for each visitor (reading is a paid call), it is never kept
// with the institution's forms, and it never appears for anyone else (server/guestForms.ts).

/** A visitor's reading of their own form, once it is done: the form, and what was left out. */
export type OwnForm = {
  form: Workflow
  left: { label: string }[]
  /** The blank form's reading and each page's size, to place each answer in its box (place.ts). */
  raw?: unknown
  pages?: { w: number; h: number }[]
  /** Practice mode shows the sample form's own pages: nothing to place. */
  practice?: boolean
}

/** Read the form the visitor chose. Throws `OwnFormError` with a line to show them. */
export async function readOwnForm(files: unknown[]): Promise<OwnForm> {
  let res: Response
  try {
    res = await fetch('/api/demo/form/read', {
      method: 'POST',
      headers: { ...guestHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ files }),
      cache: 'no-store',
    })
  } catch {
    throw new OwnFormError('No connection. Please check the internet and try again.')
  }
  const body = (await res.json().catch(() => ({}))) as Partial<OwnForm> & { error?: string; problems?: string[] }
  if (!res.ok) throw new OwnFormError(body.error ?? `Status ${res.status}`, body.problems ?? [])
  if (!body.form) throw new OwnFormError('Assisa couldn’t read that form.')
  registerForms([body.form])
  return { form: body.form, left: body.left ?? [], raw: body.raw, pages: body.pages, practice: body.practice }
}

/** How long to wait for the page's boxes to be found before the form opens as it was read. */
export const PLACE_WAIT_MS = 8000

/** The visitor's form with each answer set at its box on the real page, as the staff upload does.
 *  Whatever goes wrong (no layouts, too slow, nothing to place), the form opens as it was read. */
export async function placeOwnForm(own: OwnForm, layouts: Promise<unknown[]>, waitMs = PLACE_WAIT_MS): Promise<OwnForm> {
  if (own.practice || !own.form.pages?.length || !own.pages?.length) return own
  let stop = () => {}
  const late = new Promise<undefined>((done) => {
    const timer = setTimeout(done, waitMs)
    stop = () => clearTimeout(timer)
  })
  try {
    const found = await Promise.race([layouts, late])
    if (!found?.some(Boolean)) return own
    const form = placedOnPages(own.form, own.raw, own.pages, found)
    if (!form) return own
    registerForms([form])
    return { ...own, form }
  } catch {
    return own
  } finally {
    stop()
  }
}

/** Something about the visitor's form that the demo says out loud, in the visitor's words. */
export class OwnFormError extends Error {
  readonly problems: string[]
  constructor(message: string, problems: string[] = []) {
    super(message)
    this.problems = problems
  }
}
