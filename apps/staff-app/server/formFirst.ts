// The form the visitor chose, described for the form-first screen.
//
// The kiosk hands over the synthetic demo example or the visitor's own upload, and the screen at
// /form-first/try asks for it here by id:
//
//   GET /api/demo/forms/:id/form-first → the form, its questions, its boxes and its pages, as the
//                                        screen draws and asks them
//
// The synthetic example is public and cacheable. A visitor's own upload is described only to the
// visitor who uploaded it (guestForms.ts); anyone else's, or any institution form, is a plain 404.
//
// Nothing is re-read here: the form was already read by the kiosk, and this serves that reading in
// the screen's own terms (src/features/guest/formFirstForm.ts).

import type { IncomingMessage, ServerResponse } from 'node:http'
import { formFirstDefinition, type PageDrawing } from '../src/features/guest/formFirstForm.ts'
import type { Workflow } from '../src/types.ts'
import { SAMPLE_PAGES } from '../src/data/sampleForm.ts'
import { guestForm, guestFormPage } from './guestForms.ts'
import { visitorKey } from './guestLimits.ts'
import { json, visitorOf } from './http.ts'

export const FORM_FIRST_ROUTE = /^\/api\/demo\/forms\/([^/]+)\/form-first\/?$/

export const isFormFirstPath = (url: string) => FORM_FIRST_ROUTE.test(url)

/**
 * The pictures of the form's pages, and nothing else: `place` says where each answer goes as a
 * fraction of the page, and the screen draws every page at its own A4, so the pictures are fitted to
 * A4 whatever size they were kept at. A form with no pictures (a Word document, a form the reading
 * kept no pages for) is still drawn: the screen leaves the paper blank and writes the answers in
 * their boxes.
 */
function pagesOf(id: string, form: Workflow, req: IncomingMessage): PageDrawing[] {
  // The single public demo form is drawn here as SVG.
  const drawn = id === 'sample-account-opening-v1' ? SAMPLE_PAGES : undefined
  if (drawn) return drawn.map((p) => ({ kind: 'svg' as const, svg: p.svg }))

  // The visitor's own upload: their own pages, and only while they are still held for them.
  const owner = visitorKey(visitorOf(req))
  if (guestFormPage(owner, id, 1)) {
    return (form.pages ?? []).map((_, i) => ({
      kind: 'image' as const,
      url: `/api/demo/form/${encodeURIComponent(id)}/pages/${i + 1}`,
    }))
  }

  // Visitor-uploaded pages are private; no other form id reaches this point.
  return (form.pages ?? []).map((_, i) => ({
    kind: 'image' as const,
    url: `/api/demo/form/${encodeURIComponent(id)}/pages/${i + 1}`,
  }))
}

/**
 * `find` is the demo's own lookup — the same list the tiles are built from, so a form that can be
 * picked is a form that can be described. `held` is the visitor's own upload, if they have one.
 */
export async function handleFormFirst(
  deps: { find: (id: string) => Workflow | undefined | Promise<Workflow | undefined> },
  req: IncomingMessage,
  res: ServerResponse,
  url: string
): Promise<void> {
  const route = url.match(FORM_FIRST_ROUTE)
  if (!route) return json(res, 404, { error: 'Not found' })
  if ((req.method ?? 'GET') !== 'GET') return json(res, 405, { error: 'GET only' })
  const id = decodeURIComponent(route[1])

  // The synthetic example may be shared; an uploaded form must match this visitor's private key.
  const owner = visitorKey(visitorOf(req))
  const offered = await deps.find(id)
  const own = offered ? undefined : guestForm(owner, id)
  const form = offered ?? own
  // A form read for another visitor, a published institution form, or one already swept is a plain 404.
  if (!form) return json(res, 404, { error: 'No such form' })

  res.setHeader('Cache-Control', own ? 'private, no-store' : 'public, max-age=3600, stale-while-revalidate=86400')
  return json(res, 200, formFirstDefinition(form, pagesOf(id, form, req), undefined, { includeCustomerName: true, nameInParts: true }))
}
