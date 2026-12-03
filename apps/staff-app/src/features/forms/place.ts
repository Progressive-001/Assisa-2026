// Putting each answer in its own box on the real page, once the page's lines and boxes are found.
//
// The reading service only guesses where a box is. The page itself, looked at in the browser
// (layout.ts), knows. So the same reading is worked out again with each page's layout, which gives
// the same questions and a better place for each. One function does this for both the staff upload
// (server/forms.ts) and a visitor's own form on the demo (guest/demoForms.ts), so they cannot differ.
import type { FieldDef, Workflow } from '../../types.ts'
import { layoutFrom } from './layout.ts'
import { normalise } from './normalise.ts'

/** The form with each question written at its new place. A question with no new place is left as it was. */
export function withPlaces(form: Workflow, fresh: Workflow): Workflow {
  // The same reading gives the same questions: only where each one is written changes.
  const places = new Map(fresh.fields.map((f: FieldDef) => [f.key, f.place] as const))
  return { ...form, fields: form.fields.map((f) => (places.get(f.key) ? { ...f, place: places.get(f.key) } : f)) }
}

/** The blank form's reading, read again with what the browser found on each page. Undefined when
 *  that reading can't be made, so the form stays as it was. `layouts` is one for each page, as sent
 *  by the browser (anything that isn't a layout is the same as none). */
export function placedOnPages(form: Workflow, raw: unknown, pages: { w: number; h: number }[], layouts: unknown[]): Workflow | undefined {
  const read = normalise(raw, form.id, pages.map((p, i) => ({ ...p, layout: layoutFrom(layouts[i]) })))
  return read.ok ? withPlaces(form, read.form) : undefined
}
