// The staff console's addresses. Each page has its own, so Back returns to the list, a reload keeps
// the staff member's place, and the address of a request can be passed to a colleague (who still
// signs in, and sees it only if it is their branch's).
//
//   /                     the dashboard
//   /requests             the list   (?show=needs|solved|… : the list's view)
//   /requests/AR-…        one request
//   /requests/AR-…/live   the conversation with the customer, still open
//   /forms                the bank's forms
//   /forms/form-…         one form
//
// Only a page's name, the list's view and a request's or form's own ID are ever in an address: never
// a customer's name, a number, or what was typed in the search box (the browser keeps addresses in
// its history). The kiosk (/kiosk), the demo (/try) and approval links (/approve/…) are their own
// doors, not addresses of the console. (The demo's open example form is named in its query,
// /try?form=<id>: features/guest/formAddress.ts.)

import type { View } from './store'

const HOME: View = { name: 'dashboard' }

/** The address of a page. */
export function addressOf(view: View): string {
  switch (view.name) {
    case 'dashboard':
      return '/'
    case 'requests':
      return '/requests'
    case 'request':
      return `/requests/${encodeURIComponent(view.id)}`
    case 'new':
      return `/requests/${encodeURIComponent(view.id)}/live`
    case 'forms':
      return '/forms'
    case 'form':
      return `/forms/${encodeURIComponent(view.id)}`
  }
}

/** One part of an address as it was written; nothing if it isn't properly encoded. */
function decoded(part: string): string | undefined {
  try {
    return decodeURIComponent(part)
  } catch {
    return undefined
  }
}

/** The page at an address (its path; anything after ? or # is ignored). Nothing: not a page of the
 *  console. */
export function viewAt(path: string): View | undefined {
  const parts = path
    .replace(/[?#].*$/, '')
    .split('/')
    .filter(Boolean)
    .map(decoded)
  if (parts.some((p) => p === undefined)) return undefined
  const [place, id, more, extra] = parts as string[]
  if (!place) return HOME
  if (extra !== undefined) return undefined
  if (place === 'requests') {
    if (!id) return { name: 'requests' }
    if (more === undefined) return { name: 'request', id }
    return more === 'live' ? { name: 'new', id } : undefined
  }
  if (place === 'forms' && more === undefined) return id ? { name: 'form', id } : { name: 'forms' }
  return undefined
}

/** An address under the console's own pages (so a form or request whose ID happens to end in
 *  "kiosk" or "try" is never taken for one of the other doors). */
export const isConsoleAddress = (path: string) => /^\/(requests|forms)(\/|$)/.test(path)

/** The page to open on arriving (a reload, a link from a colleague): the one at this address, or
 *  the dashboard when the address isn't a page. */
export const viewHere = (): View => (typeof window === 'undefined' ? undefined : viewAt(window.location.pathname)) ?? HOME

/** Put a page's address in the address bar: as a new step (Back returns to the page before), or in
 *  place of the current one (a page that is gone, such as a discarded draft, isn't kept to go back to). */
export function setAddress(view: View, how: 'push' | 'replace' = 'push') {
  if (typeof window === 'undefined') return
  const to = addressOf(view)
  if (to === window.location.pathname) return
  if (how === 'push') window.history.pushState(null, '', to)
  else window.history.replaceState(null, '', to)
}

// ── The list's view (?show=…) ────────────────────────────────────────────────

/** The list's view named in an address, if it is one of the list's views. */
export function shownIn<V extends string>(search: string, views: readonly V[]): V | undefined {
  const named = new URLSearchParams(search).get('show')
  return views.find((v) => v === named)
}

/** Keep the list's view in the address, in place (choosing a view isn't a step to go back through).
 *  The usual view has the plain address. */
export function keepShown(view: string, usual: string) {
  if (typeof window === 'undefined' || !/^\/requests\/?$/.test(window.location.pathname)) return
  const to = view === usual ? '/requests' : `/requests?show=${encodeURIComponent(view)}`
  if (to !== window.location.pathname + window.location.search) window.history.replaceState(null, '', to)
}

// ── The tab's name ───────────────────────────────────────────────────────────

const PAGE: Record<View['name'], string> = { dashboard: 'Dashboard', requests: 'Requests', request: 'Request', new: 'Request', forms: 'Forms', form: 'Form' }

/** What the browser's tab and history call a page: the page's kind, never who it is about. */
export const titleOf = (view: View) => `${PAGE[view.name]} · Assisa Staff`
