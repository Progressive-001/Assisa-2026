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
// **Every form hands over.** The bank's drawn example, the second example, a form a bank published,
// and the visitor's own upload: whichever they pick, they land on that screen. It asks for the form
// by id (`/api/demo/forms/:id/form-first`, server/formFirst.ts) and the kiosk answers with the form
// already read — its questions, its boxes, its Pidgin, its pages — translated for the screen
// (features/guest/formFirstForm.ts). Nothing is re-read, and no form is guessed at.
//
// An upload is read by the kiosk first (its reader takes a PDF, a Word document or photos), and is
// then drawn on that screen like any other: the visitor's own pages, one above the other, with the
// answers in their own boxes.

import type { Workflow } from '../../types.ts'
import { formFirstDefinition, type PageDrawing } from './formFirstForm.ts'
import type { Language } from '../language/lines'

/** Same-tab handover storage: serverless memory is not a safe place to keep a visitor's upload
 *  between the upload request and the next page request. The blank-form definition and page pictures
 *  live only in this browser tab's session storage, and are cleared when the tab closes. */
export const FORM_FIRST_HANDOFF_PREFIX = 'assisa.form-first.handoff.v1:'

export function formFirstHandoffKey(formId: string): string {
  return `${FORM_FIRST_HANDOFF_PREFIX}${formId}`
}

/** Save the form the visitor just uploaded before navigating away from the kiosk. Use full prepared
 *  page images when browser storage can hold them; fall back to the already-made small previews if
 *  it cannot. No customer's answers are included. */
export function saveFormFirstHandoff(
  form: Workflow,
  pages: Array<{ type: string; data: string; preview?: string }>,
  storage?: Pick<Storage, 'setItem' | 'removeItem'>,
): boolean {
  const drawings = (usePreviews: boolean): PageDrawing[] => pages.map((page) => ({
    kind: 'image',
    url: usePreviews && page.preview ? page.preview : `data:${page.type};base64,${page.data}`,
  }))
  const key = formFirstHandoffKey(form.id)
  let target: Pick<Storage, 'setItem' | 'removeItem'> | undefined
  try {
    target = storage ?? window.sessionStorage
    target.setItem(key, JSON.stringify(formFirstDefinition(form, drawings(false), undefined, { includeCustomerName: true, nameInParts: true })))
    return true
  } catch {
    try {
      target?.removeItem(key)
      if (!target || !pages.length || pages.some((page) => !page.preview)) return false
      target.setItem(key, JSON.stringify(formFirstDefinition(form, drawings(true), undefined, { includeCustomerName: true, nameInParts: true })))
      return true
    } catch {
      try { target?.removeItem(key) } catch { /* storage may be blocked */ }
      return false
    }
  }
}

/**
 * The form-first app's address. Unset: `/form-first/` — the same origin the visitor is already on,
 * which is the one address a preview has. It is never `http://localhost:5176/`, because that is the
 * visitor's own machine, not the server this app is running on: `vite-plugin-form-first.ts` puts the
 * form-first app there instead.
 */
export const FORM_FIRST_URL: string = import.meta.env.VITE_FORM_FIRST_URL
  ? String(import.meta.env.VITE_FORM_FIRST_URL).replace(/\/?$/, '/')
  : '/form-first/'

/** The form the screen draws when it is given no other (apps/form-first: data/bankForm.ts). */
export const FORM_FIRST_FORM = 'bank'

/** Where that screen is, for the form the visitor chose. Every form goes there — the bank's examples,
 *  a published one, the visitor's own upload — and the screen asks the kiosk for it by id. */
export function formFirstHref(formId: string, base: string = FORM_FIRST_URL): string {
  return `${base.replace(/\/?$/, '/')}try?form=${encodeURIComponent(formId)}`
}

/**
 * What a kiosk selection hands over. Real form tiles keep their own id; a situation/complaint tile
 * has no form id in the form-first catalogue, so it opens the new default A4 form instead of staying
 * in the kiosk chat. Passing no id (a made-up situation choice) does the same.
 */
export function formFirstSelectionHref(formId?: string, base: string = FORM_FIRST_URL): string {
  const target = !formId || formId === 'txn-complaint' ? FORM_FIRST_FORM : formId
  return formFirstHref(target, base)
}

/**
 * What the kiosk keeps when a visitor picks a form: the form's id for the screen, the form it already
 * holds (an upload it just read), and the visitor's language, so the screen goes on in the language
 * they chose on the welcome. A complaint with no form of its own handed over, and a choice with no
 * id, open the drawn bank form.
 */
export function formFirstChoice(formId?: string, handedForm?: unknown, language?: Language) {
  return {
    // The complaint opens its own form when the kiosk hands it over (a chosen situation); with none
    // handed over, a complaint tile or no id at all opens the drawn bank form.
    formId: !formId || (formId === 'txn-complaint' && !handedForm) ? FORM_FIRST_FORM : formId,
    initialForm: handedForm,
    language: language ?? ('en' as Language),
  }
}
