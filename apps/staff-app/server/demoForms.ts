// The forms "Try the demo" offers beside the complaint: the ones staff uploaded and published (the
// newest few), so a visitor can fill in one of the bank's own forms by talking. With none published
// (or on a bank's own deployment, see `own`), the two example forms: the account opening form drawn
// for the demo (Sandbox Bank), and the Meridian A4 form from the agent deployment, FORM MTB-AO-01 —
// a real-looking paper form for a prototype bank, filled in box by box.
//
//   GET /api/demo/forms              → { forms: Workflow[], example: boolean }
//   GET /api/demo/forms/:id/pages/:n → the image of page n of the blank form (counted from 1)
//
// Public, read-only: a blank published form holds nothing personal (its questions, and its pages as
// the bank hands them out). Drafts and retired forms are never listed, and their pages never served.

import type { IncomingMessage, ServerResponse } from 'node:http'
import { MERIDIAN_FORM, MERIDIAN_PAGES, MERIDIAN_PIDGIN } from '../src/data/meridianForm.ts'
import { SAMPLE_FORM, SAMPLE_PAGES, SAMPLE_PIDGIN } from '../src/data/sampleForm.ts'
import { withPidgin } from '../src/features/forms/normalise.ts'
import type { Workflow } from '../src/types.ts'
import type { FormStore } from './formStore.ts'
import { guestFormPage, wasGuestForm } from './guestForms.ts'
import { json, visitorOf } from './http.ts'
import { visitorKey } from './guestLimits.ts'

/** How many of the bank's forms the demo offers (each is one more tile, and one more thing she says). */
export const DEMO_FORMS_MAX = 3
const ROUTE = /^\/api\/demo\/forms(?:\/([^/]+)\/pages\/(\d{1,2}))?\/?$/

export const isDemoFormsPath = (url: string) => ROUTE.test(url)

/** The example form, with its questions in Pidgin too (as a published form has them). */
export const EXAMPLE_FORM: Workflow = withPidgin(SAMPLE_FORM, SAMPLE_PIDGIN, new Map(SAMPLE_FORM.fields.map((f) => [f.key, f.question]))).form

/** The Meridian A4 form from the agent deployment, with its questions in Pidgin too. */
export const MERIDIAN_EXAMPLE: Workflow = withPidgin(MERIDIAN_FORM, MERIDIAN_PIDGIN, new Map(MERIDIAN_FORM.fields.map((f) => [f.key, f.question]))).form

/** Both example forms, in the order the tiles offer them: the A4 form first (it is the one worth
 *  watching), then the plainer drawn form. */
export const EXAMPLE_FORMS: Workflow[] = [MERIDIAN_EXAMPLE, EXAMPLE_FORM]

export type DemoFormsDeps = {
  store: FormStore
  /** Only the example, never the published forms: a bank's own deployment (real staff accounts),
   *  unless it says otherwise (DEMO_FORMS=published). */
  exampleOnly: boolean
}

/** The published forms, newest first (the few the demo offers); none on a bank's own deployment.
 *  A form published again under the same name is offered once: its newest. */
async function publishedForms(deps: DemoFormsDeps): Promise<Workflow[]> {
  if (deps.exampleOnly) return []
  const all = await deps.store.list().catch(() => [])
  const named = new Set<string>()
  return all
    .filter((r) => r.status === 'published')
    .sort((a, b) => (b.publishedAt ?? b.uploadedAt) - (a.publishedAt ?? a.uploadedAt))
    .filter((r) => {
      const name = r.form.name.trim().toLowerCase()
      return !named.has(name) && !!named.add(name)
    })
    .slice(0, DEMO_FORMS_MAX)
    .map((r) => r.form)
}

/** The form the demo offers with this id — the same list the tiles are built from, so anything a
 *  visitor can pick is anything this can answer for. A visitor's own upload is not here (it is held
 *  for them alone, guestForms.ts), so it is looked for there by its caller. */
export async function findDemoForm(deps: DemoFormsDeps, id: string): Promise<Workflow | undefined> {
  const forms = await publishedForms(deps)
  const offered = forms.length ? forms : EXAMPLE_FORMS
  return offered.find((f) => f.id === id)
}

export async function handleDemoForms(deps: DemoFormsDeps, req: IncomingMessage, res: ServerResponse, url: string): Promise<void> {
  const route = url.match(ROUTE)
  if (!route) return json(res, 404, { error: 'Not found' })
  if (req.method !== 'GET') return json(res, 405, { error: 'GET only' })
  const forms = await publishedForms(deps)

  if (!route[1]) {
    res.setHeader('Cache-Control', 'no-store')
    return forms.length ? json(res, 200, { forms, example: false }) : json(res, 200, { forms: EXAMPLE_FORMS, example: true })
  }

  const id = decodeURIComponent(route[1])
  const n = Number(route[2])
  const send = (type: string, data: Buffer | string, cache = true) => {
    res.statusCode = 200
    res.setHeader('Content-Type', type)
    // A published form's pages never change (publishing again makes a new form), so they may be
    // cached. A visitor's own form may not: it is their document, and it is gone after a day.
    res.setHeader('Cache-Control', cache ? 'public, max-age=3600' : 'private, no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    // A page drawn as SVG (the example form) may never run anything.
    res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'")
    res.end(data)
  }
  if (id === MERIDIAN_EXAMPLE.id) {
    const page = MERIDIAN_PAGES[n - 1]
    return page ? send('image/svg+xml', page.svg) : json(res, 404, { error: 'No such page' })
  }
  if (id === EXAMPLE_FORM.id) {
    const page = SAMPLE_PAGES[n - 1]
    return page ? send('image/svg+xml', page.svg) : json(res, 404, { error: 'No such page' })
  }
  // A visitor's own form, uploaded in this same demo: it lives at the same URL shape as a published
  // form's pages, because that is the URL the form panel asks for. Only the visitor who uploaded it
  // is served (guestForms.ts).
  const own = guestFormPage(visitorKey(visitorOf(req)), id, n)
  if (own) return send(own.type, own.data, false)
  // A form that was read for a visitor, but is not this visitor's (or has been swept): never served,
  // and never quietly matched against a published form that happens to share its id.
  if (wasGuestForm(id)) return json(res, 404, { error: 'No such page' })
  // Only a form the demo offers: never a draft's or a retired form's pages.
  const form = forms.find((f) => f.id === id)
  const page = form && n >= 1 && n <= (form.pages?.length ?? 0) ? await deps.store.page(id, n) : undefined
  if (!page) return json(res, 404, { error: 'No such page' })
  send(page.type, page.data)
}
