// Putting each answer in its own box on the real page, once the page's lines and boxes are found.
//
// The reading service only guesses where a box is. The page itself, looked at in the browser
// (layout.ts), knows. So the same reading is worked out again with each page's layout, which gives
// the same questions and a better place for each. One function does this for both the staff upload
// (server/forms.ts) and a visitor's own form on the demo (guest/demoForms.ts), so they cannot differ.
import type { FieldDef, Workflow } from '../../types.ts'
import { layoutFrom } from './layout.ts'
import { normalise } from './normalise.ts'

/** One layout for each page of the form: nothing else can be matched to its pages. */
export const oneForEachPage = (form: Workflow, layouts: unknown[]) => !!form.pages?.length && layouts.length === form.pages.length

/** The form with each question written at its new place. A box not found on a page that was looked at
 *  gets no place at all (never the reader's guess, which is often rows off): staff put it on the page,
 *  and until then it is still asked and answered. A page that was not looked at (`looked`) keeps what
 *  the reader said. */
export function withPlaces(form: Workflow, fresh: Workflow, looked: boolean[] = []): Workflow {
  // The same reading gives the same questions: only where each one is written changes.
  const places = new Map(fresh.fields.map((f: FieldDef) => [f.key, f.place] as const))
  const move = (f: FieldDef): FieldDef => {
    const place = places.get(f.key)
    if (place) return { ...f, place }
    if (f.place && looked[f.place.page - 1]) {
      const { place: _guess, ...rest } = f
      return rest
    }
    return f
  }
  return { ...form, fields: form.fields.map(move) }
}

/** The blank form's reading, read again with what the browser found on each page. Undefined when
 *  that can't be done (not one layout for each page, or no reading), so the form stays as it was.
 *  `layouts` is as sent by the browser: anything that isn't a layout is the same as none. */
export function placedOnPages(form: Workflow, raw: unknown, layouts: unknown[]): Workflow | undefined {
  if (!oneForEachPage(form, layouts)) return undefined
  const found = layouts.map(layoutFrom)
  const read = normalise(raw, form.id, form.pages!.map((p, i) => ({ ...p, layout: found[i] })))
  return read.ok ? withPlaces(form, read.form, found.map(Boolean)) : undefined
}
