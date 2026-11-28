// The bank's own forms in "Try the demo": the ones staff uploaded and published (or the example
// form when there are none), offered beside the complaint so a visitor can fill one in by talking.
// Fetched once a visit from the public list (server/demoForms.ts); blank forms hold nothing personal.
import { useSyncExternalStore } from 'react'
import { askOrder, isComplaint, registerForms } from '../../data/forms'
import type { Workflow } from '../../types'
import type { Layout } from '../forms/layout'
import { normalise } from '../forms/normalise'
import { GUEST_LIMITS, guestHeaders } from './guest'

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
export type OwnForm = { form: Workflow; left: { label: string }[] }
/** As read, before the pages' lines and boxes are known: with the reading itself, to place it. */
export type OwnReading = OwnForm & { reading?: unknown }

/** Read the form the visitor chose. Throws `OwnFormError` with a line to show them. */
export async function readOwnForm(files: unknown[]): Promise<OwnReading> {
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
  const body = (await res.json().catch(() => ({}))) as Partial<OwnReading> & { error?: string; problems?: string[] }
  if (!res.ok) throw new OwnFormError(body.error ?? `Status ${res.status}`, body.problems ?? [])
  if (!body.form) throw new OwnFormError('Assisa couldn’t read that form.')
  registerForms([body.form])
  return { form: body.form, left: body.left ?? [], reading: body.reading }
}

/**
 * The visitor's form with each answer in its place: the reading put together again with what the
 * browser found on each page (its lines, boxes, tick squares and printed words), by the same rules
 * the server uses (normalise). Without this the demo wrote each answer where the reading service
 * guessed the box was, a row or so off (seen on /try, 27 Nov 2026: the address on the city's line).
 * Only for the pages the visitor sent, as sent; otherwise the form as read.
 */
export function placeOwnForm(own: OwnReading, pages: { w?: number; h?: number }[], layouts: (Layout | null)[]): OwnForm {
  const sizes = own.form.pages ?? []
  const same = sizes.length > 0 && sizes.length === pages.length && pages.every((p, i) => p.w === sizes[i].w && p.h === sizes[i].h)
  if (!own.reading || !same || !layouts.some(Boolean)) return { form: own.form, left: own.left }
  const placed = normalise(own.reading, own.form.id, sizes.map((s, i) => ({ ...s, ...(layouts[i] ? { layout: layouts[i] } : {}) })))
  // The same questions, only better placed: anything else means something changed, so the form stays as read.
  if (!placed.ok || placed.form.fields.map((f) => f.key).join() !== own.form.fields.map((f) => f.key).join()) return { form: own.form, left: own.left }
  registerForms([placed.form])
  return { form: placed.form, left: own.left }
}

/** Something about the visitor's form that the demo says out loud, in the visitor's words. */
export class OwnFormError extends Error {
  readonly problems: string[]
  constructor(message: string, problems: string[] = []) {
    super(message)
    this.problems = problems
  }
}
