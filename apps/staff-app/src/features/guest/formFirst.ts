// Where the form-first screen lives (apps/form-first): the A4 form as the whole screen, filled in by
// Assisa with her cursor, its nine steps, its camera and its read-back.
//
// "Try the demo" picks a form first — the kiosk's own welcome, its tiles, its upload box — and from
// there the visitor lands on that screen: the form they chose is drawn there, at the size the drawing
// deserves, instead of beside a conversation column. The picking screen is the kiosk's; the form and
// everything after it is the form-first app's.
//
// **Both apps on one address.** The two are deployed separately (docs/DEPLOY_VERCEL.md), but they are
// also served from one: `vite-plugin-form-first.ts` in this app's dev and preview server mounts the
// form-first app's build under `/form-first`, and `/form-first/try` is then on the same origin as the
// kiosk that hands over to it. That matters because a preview of this repository is a single address
// per port, and a link between two ports would be a link between two hosts.
//
// The form-first app draws one form (the Meridian Trust account-opening form, its 37 boxes), so that
// is what hands over: a form the bank published, or a visitor's own upload, keeps the kiosk's own fill
// — which reads any form, and reads a PDF, a Word document or photos, where the form-first app reads a
// PDF only. Its upload is also its own control, and a browser only opens a file picker from a press in
// the same page, so handing an upload over would land a visitor on a screen with its picker shut.

/**
 * The form-first app's address. Unset: `/form-first/` — the same origin the visitor is already on,
 * which is the one address a preview has. It is never `http://localhost:5176/`, because that is the
 * visitor's own machine, not the server this app is running on: `vite-plugin-form-first.ts` puts the
 * form-first app there instead.
 */
export const FORM_FIRST_URL: string = import.meta.env.VITE_FORM_FIRST_URL
  ? String(import.meta.env.VITE_FORM_FIRST_URL).replace(/\/?$/, '/')
  : '/form-first/'

/** The form the form-first app draws. */
export const FORM_FIRST_FORM = 'meridian-personal-ao-01'

/** Where that screen is. */
export function formFirstHref(base: string = FORM_FIRST_URL): string {
  return `${base.replace(/\/?$/, '/')}try?form=bank`
}

/** A form the form-first app can draw (its own form, by id). */
export const drawnByFormFirst = (formId: string) => formId === FORM_FIRST_FORM
