// Where the form-first screen lives (apps/form-first): the A4 form as the whole screen, filled in by
// Assisa with her cursor, its nine steps, its camera and its read-back.
//
// "Try the demo" picks a form first — the kiosk's own welcome, its tiles, its upload box — and from
// there the visitor lands on that screen: the form they chose is drawn there, at the size the drawing
// deserves, instead of beside a conversation column. The picking screen is the kiosk's; the form and
// everything after it is the form-first app's.
//
// The form-first app draws one form (the Meridian Trust account-opening form, its 37 boxes), so that
// is what hands over: a form the bank published, or a visitor's own upload, keeps the kiosk's own fill
// — which reads any form, and reads a PDF, a Word document or photos, where the form-first app reads a
// PDF only. Its upload is also its own control, and a browser only opens a file picker from a press in
// the same page, so handing an upload over would land a visitor on a screen with its picker shut.

/** The form-first app's address: set for a deployment (VITE_FORM_FIRST_URL); in development its own
 *  server. '' when it isn't known, and the kiosk keeps the form itself. */
export const FORM_FIRST_URL: string = (() => {
  const set = import.meta.env.VITE_FORM_FIRST_URL
  if (set) return set.replace(/\/?$/, '/')
  return import.meta.env.DEV ? 'http://localhost:5176/' : ''
})()

/** The form the form-first app draws. */
export const FORM_FIRST_FORM = 'meridian-personal-ao-01'

/** Where that screen is. '' when the screen isn't configured. */
export function formFirstHref(base: string = FORM_FIRST_URL): string {
  return base ? `${base.replace(/\/?$/, '/')}try?form=bank` : ''
}

/** A form the form-first app can draw (its own form, by id). */
export const drawnByFormFirst = (formId: string) => formId === FORM_FIRST_FORM
