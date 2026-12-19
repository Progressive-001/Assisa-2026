// The demo's address for an open form (`/try?form=<id>`), and what to do with it when the page loads
// or the browser's Back and Forward buttons are used. Pure: no browser objects are touched here, so
// every rule can be tested in Node. KioskDemo does the pushing and replacing of history.
//
// Only a form that can be built again from its ID alone gets an address (today: the example account
// opening form). A complaint with its chosen situation, or a visitor's own upload, cannot be: its
// pages live only in this tab. Those forms still get a history entry (so Back returns to the welcome),
// but the address stays `/try`. Only the form's ID is ever in an address, never anything of the visitor's.

import { SAMPLE_FORM, SAMPLE_PAGES, sampleFormWithPidgin } from '../../data/sampleForm'
import type { Language } from '../language/lines'
import { formFirstDefinition } from './formFirstForm'

/** The example account opening form. */
export const EXAMPLE_FORM_ID = 'sample-account-opening-v1'

/** What the example's tile hands over: the form with its drawn pages. The tile, a reload and Forward
 *  all use this, so all three give the same form, with no network call. */
export function exampleFormDefinition() {
  const drawings = SAMPLE_PAGES.map((page) => ({ kind: 'svg' as const, svg: page.svg }))
  return formFirstDefinition(sampleFormWithPidgin(), drawings, undefined, { includeCustomerName: true, nameInParts: true })
}

/** The forms that can be opened again from their ID alone, each with what its tile hands over. */
export const REOPENS: Record<string, () => unknown> = {
  [EXAMPLE_FORM_ID]: exampleFormDefinition,
}

/** Whether this ID can be opened again from the address. */
export const reopens = (id: string): boolean => Object.hasOwn(REOPENS, id)

/** The form's name, for the feedback (it carries the form's title, never anything the visitor said). */
export const reopenedName = (id: string): string => (id === EXAMPLE_FORM_ID ? SAMPLE_FORM.name : '')

/** The `form` value of an address's query, if it looks like an ID. */
export function formInAddress(search: string): string | undefined {
  const id = new URLSearchParams(search).get('form')
  return id !== null && /^[\w-]{1,80}$/.test(id) ? id : undefined
}

/** The same address with `form` set (or taken out, with no ID). Every other query value stays, and so
 *  does a prefix such as `/staff/try`. */
export function addressWithForm(pathname: string, search: string, id?: string): string {
  const query = new URLSearchParams(search)
  if (id) query.set('form', id)
  else query.delete('form')
  const text = query.toString()
  return text ? `${pathname}?${text}` : pathname
}

/** What the demo writes into a history entry's state when a form is opened. */
export type FormMark = {
  assisaForm: string
  language: Language
  /** Whether the address names the form (it can be built again from its ID). */
  reopens: boolean
  /** The visitor already answered in this form: a reload of it is the same demo, not a new one. */
  spent?: boolean
  /** The entry was not made by the demo (a shared link), so leaving must not go Back out of the demo. */
  deepLink?: boolean
}

/** A history state, if it is one the demo wrote. */
export function markOf(state: unknown): FormMark | undefined {
  if (!state || typeof state !== 'object') return undefined
  const s = state as Record<string, unknown>
  if (typeof s.assisaForm !== 'string' || !/^[\w-]{1,80}$/.test(s.assisaForm)) return undefined
  return {
    assisaForm: s.assisaForm,
    language: s.language === 'pcm' ? 'pcm' : 'en',
    reopens: s.reopens === true,
    spent: s.spent === true ? true : undefined,
    deepLink: s.deepLink === true ? true : undefined,
  }
}

/** What to do when the page loads. A form opens only if it reopens and a demo is left, or if the page
 *  was reloaded on an entry already marked spent for that form (`sameDemo`: a reload of a form still
 *  being filled is the same demo). Coming to that entry any other way (Back or Forward from another
 *  page) is a new demo. `clean`: the address names a form that does not open, so the caller takes
 *  `form` out of it. */
export function onLoad({ search, state, demosLeft, reload = false }: { search: string; state: unknown; demosLeft: number; reload?: boolean }): {
  open?: { formId: string; language: Language }
  clean: boolean
  sameDemo?: true
} {
  const id = formInAddress(search)
  if (!id) return { clean: false }
  if (!reopens(id)) return { clean: true }
  const mark = markOf(state)
  const open = { formId: id, language: mark?.language ?? 'en' }
  if (reload && mark?.spent === true && mark.assisaForm === id) return { open, clean: false, sameDemo: true }
  if (demosLeft > 0) return { open, clean: false }
  return { clean: true }
}

/** What the page does when the browser moves between history entries. */
export type PopAction =
  | { do: 'nothing' }
  /** Show the welcome (leaving any open form). `clean`: take a form that does not open out of the address. */
  | { do: 'welcome'; clean: boolean }
  | { do: 'open'; formId: string; language: Language }
  /** The entry says a form that cannot be built again was open, and none is: forget that. */
  | { do: 'forget' }

/** Back or Forward: decided by the address and the entry's state together. `openForm` is the form on
 *  the screen now, if any. */
export function onPopstate({ search, state, openForm, demosLeft }: {
  search: string
  state: unknown
  openForm: string | null
  demosLeft: number
}): PopAction {
  const id = formInAddress(search)
  if (id && reopens(id)) {
    if (openForm === id) return { do: 'nothing' }
    // Coming back to a form that was left is a new demo: only a reload is the same one. So the entry's
    // spent mark is not counted here.
    const load = onLoad({ search, state, demosLeft })
    return load.open ? { do: 'open', ...load.open } : { do: 'welcome', clean: true }
  }
  const named = markOf(state)?.assisaForm
  if (!named) return { do: 'welcome', clean: id !== undefined }
  // An entry for a form that cannot be built again (the address has no form).
  if (openForm === named) return { do: 'nothing' }
  return openForm ? { do: 'welcome', clean: false } : { do: 'forget' }
}
