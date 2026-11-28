// The console's side of the institution's forms (server/forms.ts): list them, have Assisa read an
// uploaded blank form, change a draft's wording, publish, retire, remove. The forms are kept here
// in memory for the session and added to the forms Assisa can fill in (data/forms.ts).
import { useSyncExternalStore } from 'react'
import { registerForms } from '../../data/forms'
import type { Staff, Workflow } from '../../types'
import { guestHeaders, isGuest } from '../guest/guest'
import type { Layout } from './layout'
import type { LeftOut, FormEdit } from './normalise'

export type FormStatus = 'draft' | 'published' | 'retired'

/** A form as the server keeps it (server/formStore.ts). */
export type FormRecord = {
  form: Workflow
  status: FormStatus
  left: LeftOut[]
  notes: string[]
  uploadedAt: number
  uploadedBy: { id: string; name: string }
  publishedAt?: number
  publishedBy?: { id: string; name: string }
  retiredAt?: number
  reading: { model: string; dollars?: number; practice: boolean }
  pidgin?: { at: number; model: string; dollars?: number; practice: boolean }
  files: { name: string; bytes: number }[]
}

/** How each status reads on screen. */
export const FORM_STATUS: Record<FormRecord['status'], { label: string; hint: string }> = {
  draft: { label: 'Draft', hint: 'Check the questions, then publish' },
  published: { label: 'Published', hint: 'Staff can help customers with it' },
  retired: { label: 'Retired', hint: 'No new requests; those already on it keep it' },
}

export class FormsError extends Error {
  readonly status: number
  readonly problems: string[]
  constructor(status: number, message: string, problems: string[] = []) {
    super(message)
    this.status = status
    this.problems = problems
  }
}

const headers = (staff: Staff) => ({ ...guestHeaders(), 'X-Assisa-Staff-Id': staff.id, 'Content-Type': 'application/json' })

async function call<T>(staff: Staff, path: string, init: RequestInit = {}): Promise<T> {
  let res: Response
  try {
    res = await fetch(`/api/forms${path}`, { ...init, headers: headers(staff), cache: 'no-store' })
  } catch {
    throw new FormsError(0, 'No connection. Please check the internet and try again.')
  }
  const body = (await res.json().catch(() => ({}))) as T & { error?: string; problems?: string[] }
  if (!res.ok) throw new FormsError(res.status, body.error ?? `Status ${res.status}`, body.problems)
  return body
}

// ── The session's forms ──

type State = { records: FormRecord[]; loaded: boolean }
let state: State = { records: [], loaded: false }
const listeners = new Set<() => void>()
const set = (records: FormRecord[]) => {
  // Every form is known to the engine (a request on a retired form still opens); only published
  // ones are offered for new requests.
  registerForms(records.map((r) => r.form))
  state = { records: [...records].sort((a, b) => b.uploadedAt - a.uploadedAt), loaded: true }
  for (const l of listeners) l()
}
const upsert = (record: FormRecord) => set([record, ...state.records.filter((r) => r.form.id !== record.form.id)])

export function useForms(): State {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => state,
    () => state,
  )
}

/** The forms new requests can use: published ones, newest first. */
export const publishedForms = (records: FormRecord[]) => records.filter((r) => r.status === 'published').map((r) => r.form)

export async function loadForms(staff: Staff) {
  const got = await call<{ forms: FormRecord[] }>(staff, '')
  set(got.forms)
}

/** Forget the session's forms (sign-out). The engine keeps knowing them: they hold no personal details. */
export const clearForms = () => {
  state = { records: [], loaded: false }
  for (const l of listeners) l()
}

// ── The real form's pages ──
// Fetched once a session with the staff member's sign-in, and shown from memory after that.

const pageUrls = new Map<string, Promise<string>>()

/** Page `n` (from 1) of a form's real pages, as an address the page can show. */
export function pageUrl(staff: Staff, formId: string, n: number): Promise<string> {
  const key = `${formId}:${n}`
  let url = pageUrls.get(key)
  if (!url) {
    // "Try the demo" has no staff sign-in: its forms' pages come from the public list (server/demoForms.ts).
    url = (isGuest() ? fetch(`/api/demo/forms/${encodeURIComponent(formId)}/pages/${n}`) : fetch(`/api/forms/${encodeURIComponent(formId)}/pages/${n}`, { headers: headers(staff) }))
      .then((res) => (res.ok ? res.blob() : Promise.reject(new FormsError(res.status, 'The page couldn’t be loaded'))))
      .then((blob) => URL.createObjectURL(blob))
    // A failed load is tried again next time.
    url.catch(() => pageUrls.delete(key))
    pageUrls.set(key, url)
  }
  return url
}

/** A file ready to send: a page image comes with its size in pixels. */
export type Prepared = {
  name: string
  type: string
  data: string
  w?: number
  h?: number
  layout?: Layout
  /** The page as the browser already drew it (a small JPEG), so it can be shown at once — while it
   *  is still being read, and for a form the server keeps no page images of (a PDF). Never sent. */
  preview?: string
}

export async function readUploadedForm(staff: Staff, files: Prepared[]): Promise<FormRecord> {
  const got = await call<{ form: FormRecord }>(staff, '/read', { method: 'POST', body: JSON.stringify({ files }) })
  upsert(got.form)
  keepPages(got.form, files)
  return got.form
}

/** The pages just sent are the form's pages: show them from here, not downloaded back (on a slow
 *  connection that took a minute). Not in practice mode, which shows the sample form's own pages. */
function keepPages(record: FormRecord, files: Prepared[]) {
  if (record.reading.practice) return
  keepPageImages(record.form, files)
}

/** The form's pages are the images just sent (the same number, the same sizes): shown from here.
 *  A visitor's own form in the demo needs this too: its pages live only in the memory of the server
 *  that read it, and another of the host's servers may answer the next request (a page that never
 *  came, under an endless loader). Returns whether they were kept. */
export function keepPageImages(form: Workflow, files: Prepared[]): boolean {
  const pages = form.pages ?? []
  if (!pages.length || pages.length !== files.length || files.some((f, i) => !f.type.startsWith('image/') || f.w !== pages[i].w || f.h !== pages[i].h)) return false
  files.forEach((f, i) => {
    const bytes = Uint8Array.from(atob(f.data), (c) => c.charCodeAt(0))
    pageUrls.set(`${form.id}:${i + 1}`, Promise.resolve(URL.createObjectURL(new Blob([bytes], { type: f.type }))))
  })
  return true
}

/** Where the lines, boxes and words are on each page (found while Assisa read it): each answer is
 *  then put in its own box. */
export async function placeForm(staff: Staff, id: string, layouts: (Layout | null)[]): Promise<FormRecord> {
  const got = await call<{ form: FormRecord }>(staff, `/${encodeURIComponent(id)}/layout`, { method: 'POST', body: JSON.stringify({ layouts }) })
  upsert(got.form)
  return got.form
}

export async function editForm(staff: Staff, id: string, edit: FormEdit): Promise<FormRecord> {
  const got = await call<{ form: FormRecord }>(staff, `/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ edit }) })
  upsert(got.form)
  return got.form
}

// ── The questions in Pidgin ──
// Written once a form is read, while staff look over the English: never in the way. What is
// happening for each form is kept for the session, so a failed try isn't started again by itself.

export type PidginStatus = { state: 'writing' } | { state: 'failed'; message: string }
let pidgin: Record<string, PidginStatus> = {}
const pidginListeners = new Set<() => void>()
const setPidgin = (id: string, status: PidginStatus | undefined) => {
  pidgin = { ...pidgin }
  if (status) pidgin[id] = status
  else delete pidgin[id]
  for (const l of pidginListeners) l()
}

/** Whether a form's questions are being written in Pidgin, or that didn't work. */
export function usePidginStatus(id: string): PidginStatus | undefined {
  return useSyncExternalStore(
    (l) => {
      pidginListeners.add(l)
      return () => pidginListeners.delete(l)
    },
    () => pidgin[id],
  )
}

/** Have the draft's questions still without Pidgin written in Pidgin. */
export async function writePidgin(staff: Staff, id: string): Promise<void> {
  if (pidgin[id]?.state === 'writing') return
  setPidgin(id, { state: 'writing' })
  try {
    const got = await call<{ form: FormRecord }>(staff, `/${encodeURIComponent(id)}/pidgin`, { method: 'POST', body: '{}' })
    upsert(got.form)
    setPidgin(id, undefined)
  } catch (e) {
    setPidgin(id, { state: 'failed', message: e instanceof FormsError ? e.message : 'The questions couldn’t be written in Pidgin just now. Please try again.' })
  }
}

export async function publishForm(staff: Staff, id: string): Promise<FormRecord> {
  const got = await call<{ form: FormRecord }>(staff, `/${encodeURIComponent(id)}/publish`, { method: 'POST', body: '{}' })
  upsert(got.form)
  return got.form
}

export async function retireForm(staff: Staff, id: string): Promise<FormRecord> {
  const got = await call<{ form: FormRecord }>(staff, `/${encodeURIComponent(id)}/retire`, { method: 'POST', body: '{}' })
  upsert(got.form)
  return got.form
}

export async function removeForm(staff: Staff, id: string): Promise<void> {
  await call(staff, `/${encodeURIComponent(id)}`, { method: 'DELETE' })
  set(state.records.filter((r) => r.form.id !== id))
}
