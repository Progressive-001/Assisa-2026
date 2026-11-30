// The public "Try the demo" picker exposes only the synthetic account-opening example. Published
// institution forms are private to staff; an upload made by a visitor is available only to that same
// visitor through guestForms.ts.
//
//   GET /api/demo/forms              → the single synthetic example
//   GET /api/demo/forms/:id/pages/:n → a page of that example, or the requesting visitor's own upload

import type { IncomingMessage, ServerResponse } from 'node:http'
import { SAMPLE_FORM, SAMPLE_PAGES, SAMPLE_PIDGIN } from '../src/data/sampleForm.ts'
import { withPidgin } from '../src/features/forms/normalise.ts'
import type { Workflow } from '../src/types.ts'
import { guestFormPage, wasGuestForm } from './guestForms.ts'
import { json, visitorOf } from './http.ts'
import { visitorKey } from './guestLimits.ts'

const ROUTE = /^\/api\/demo\/forms(?:\/([^/]+)\/pages\/(\d{1,2}))?\/?$/
export const isDemoFormsPath = (url: string) => ROUTE.test(url)

/** The one public demo form, with its questions in Pidgin too. */
export const EXAMPLE_FORM: Workflow = withPidgin(
  SAMPLE_FORM,
  SAMPLE_PIDGIN,
  new Map(SAMPLE_FORM.fields.map((f) => [f.key, f.question]))
).form
export const EXAMPLE_FORMS: Workflow[] = [EXAMPLE_FORM]

/** The one form a new visitor can discover in the demo. Never returns an institution form. */
export function findDemoForm(id: string): Workflow | undefined {
  return id === EXAMPLE_FORM.id ? EXAMPLE_FORM : undefined
}

export async function handleDemoForms(req: IncomingMessage, res: ServerResponse, url: string): Promise<void> {
  const route = url.match(ROUTE)
  if (!route) return json(res, 404, { error: 'Not found' })
  if (req.method !== 'GET') return json(res, 405, { error: 'GET only' })

  if (!route[1]) {
    res.setHeader('Cache-Control', 'public, max-age=3600, stale-while-revalidate=86400')
    return json(res, 200, { forms: EXAMPLE_FORMS, example: true })
  }

  const id = decodeURIComponent(route[1])
  const n = Number(route[2])
  const send = (type: string, data: Buffer | string, isVisitorUpload = false) => {
    res.statusCode = 200
    res.setHeader('Content-Type', type)
    res.setHeader('Cache-Control', isVisitorUpload ? 'private, no-store' : 'public, max-age=3600, stale-while-revalidate=86400')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    // A page drawn as SVG may never run anything.
    res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'")
    res.end(data)
  }

  if (id === EXAMPLE_FORM.id) {
    const page = SAMPLE_PAGES[n - 1]
    return page ? send('image/svg+xml', page.svg) : json(res, 404, { error: 'No such page' })
  }

  // Visitor uploads use the same URL shape, but are resolved only against the visitor's private key.
  const own = guestFormPage(visitorKey(visitorOf(req)), id, n)
  if (own) return send(own.type, own.data, true)
  // A form read for another visitor (or already swept) must not resolve as an institution form.
  if (wasGuestForm(id)) return json(res, 404, { error: 'No such page' })
  // No published, draft, or retired institution forms are accessible through the public demo route.
  return json(res, 404, { error: 'No such page' })
}
