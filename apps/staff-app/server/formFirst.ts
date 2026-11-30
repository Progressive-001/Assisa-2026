// The form the visitor chose, described for the form-first screen.
//
// The kiosk hands every form over — the bank's drawn example, the second example, a form a bank
// published, or the visitor's own upload — and the screen at /form-first/try asks for it here by id:
//
//   GET /api/demo/forms/:id/form-first → the form, its questions, its boxes and its pages, as the
//                                        screen draws and asks them
//
// Public, like the demo's own forms: what it describes is what the tiles already offer. A visitor's
// own upload is described only to the visitor who uploaded it (guestForms.ts); anyone else's is a
// plain 404, exactly as its pages are.
//
// Nothing is re-read here: the form was already read by the kiosk, and this serves that reading in
// the screen's own terms (src/features/guest/formFirstForm.ts).

import type { IncomingMessage, ServerResponse } from 'node:http'
import { formFirstDefinition, type PageDrawing } from '../src/features/guest/formFirstForm.ts'
import type { Workflow } from '../src/types.ts'
import { MERIDIAN_PAGES } from '../src/data/meridianForm.ts'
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
  // The two example forms are drawn here, as SVG (their own page drawings).
  const drawn = id === 'meridian-personal-ao-01' ? MERIDIAN_PAGES : id === 'sample-account-opening-v1' ? SAMPLE_PAGES : undefined
  if (drawn) return drawn.map((p) => ({ kind: 'svg' as const, svg: p.svg }))

  // The visitor's own upload: their own pages, and only while they are still held for them.
  const owner = visitorKey(visitorOf(req))
  if (guestFormPage(owner, id, 1)) {
    return (form.pages ?? []).map((_, i) => ({
      kind: 'image' as const,
      url: `/api/demo/form/${encodeURIComponent(id)}/pages/${i + 1}`,
    }))
  }

  // A published form: its pages are served by the demo-forms route, at the same URL shape.
  return (form.pages ?? []).map((_, i) => ({
    kind: 'image' as const,
    url: `/api/demo/forms/${encodeURIComponent(id)}/pages/${i + 1}`,
  }))
}

/**
 * `find` is the demo's own lookup — the same list the tiles are built from, so a form that can be
 * picked is a form that can be described. `held` is the visitor's own upload, if they have one.
 */
export async function handleFormFirst(
  deps: { find: (id: string) => Promise<Workflow | undefined> },
  req: IncomingMessage,
  res: ServerResponse,
  url: string
): Promise<void> {
  const route = url.match(FORM_FIRST_ROUTE)
  if (!route) return json(res, 404, { error: 'Not found' })
  if ((req.method ?? 'GET') !== 'GET') return json(res, 405, { error: 'GET only' })
  const id = decodeURIComponent(route[1])

  // A form offered by the demo, or the visitor's own upload (and only ever their own).
  const owner = visitorKey(visitorOf(req))
  const form = (await deps.find(id)) ?? guestForm(owner, id)
  // A form read for another visitor, or one already swept, is a plain 404 too: the demo never
  // admits it holds a visitor's document (whether it once did changes nothing it says).
  if (!form) return json(res, 404, { error: 'No such form' })

  res.setHeader('Cache-Control', 'private, no-store')
  return json(res, 200, formFirstDefinition(form, pagesOf(id, form, req)))
}
