import { useEffect, useSyncExternalStore } from 'react'
import { scrollToTarget } from '../lib/smoothScroll'
import { preloadPage } from './pages'

// A deliberately small client-side router: the site has a handful of static pages,
// so pathname matching plus pushState covers it without a dependency.

const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  window.addEventListener('popstate', listener)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('popstate', listener)
  }
}

/** The current pathname, re-rendering whenever it changes. */
export function usePathname() {
  return useSyncExternalStore(subscribe, () => window.location.pathname)
}

// Through Lenis: a glide on the same page, a jump to a new one (which also ends any glide still running).
function scrollToHash(hash: string, immediate: boolean) {
  let id = ''
  try {
    id = decodeURIComponent(hash.slice(1))
  } catch {
    // A mistyped address part: the page opens at its top.
  }
  const target = id ? document.getElementById(id) : null
  scrollToTarget(target ?? 0, { immediate })
}

// A link pressed while an earlier one is still fetching its page: only the latest one is followed,
// and the back button ends any that is still waiting.
let turn = 0
if (typeof window !== 'undefined') window.addEventListener('popstate', () => void turn++)
/** How long a link waits for its page's code before changing the page anyway (the skeleton shows). */
const PAGE_WAIT_MS = 2500

export function navigate(to: string) {
  const url = new URL(to, window.location.href)
  const samePage = url.pathname === window.location.pathname
  const mine = ++turn

  if (samePage) {
    if (url.hash !== window.location.hash) window.history.pushState(null, '', url)
    scrollToHash(url.hash, false)
    return
  }

  const go = () => {
    if (mine !== turn) return
    window.history.pushState(null, '', url)
    listeners.forEach((listener) => listener())
    // Wait for the new page to render, then jump (no glide across a page change).
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        scrollToHash(url.hash, true)
        if (!url.hash) document.getElementById('main')?.focus({ preventScroll: true })
      }),
    )
  }

  // The page's own code first, so the page changes in one step with nothing to wait for on screen.
  // If the code cannot be fetched (the connection dropped, or the site was updated under this tab),
  // the address is loaded in full instead: the server sends that page's own HTML and current files.
  let waited = false
  const tooLong = window.setTimeout(() => {
    waited = true
    go()
  }, PAGE_WAIT_MS)
  void preloadPage(url.pathname).then((ok) => {
    window.clearTimeout(tooLong)
    if (waited || mine !== turn) return
    if (ok) go()
    else window.location.assign(url)
  })
}

/**
 * A first visit to an address that names a part of a page ("/#demo", "/company#roadmap") opens at that
 * part, once the page is drawn and its fonts are in. The router does the same for its own links.
 */
export function openAtAddressPart() {
  const hash = window.location.hash
  if (!hash) return
  const go = () => requestAnimationFrame(() => requestAnimationFrame(() => {
    // Not if the visitor has already moved on, or scrolled.
    if (window.location.hash === hash && window.scrollY < 4) scrollToHash(hash, true)
  }))
  if (document.fonts?.ready) void document.fonts.ready.then(go, go)
  else go()
}

/**
 * Swaps the address shown for the page's current one, without a new history entry (a moved page).
 * `to` may end in "#part": the part of the new page that took over, used when the link names none.
 */
export function correctAddress(to: string) {
  const [pathname, part] = to.split('#')
  const hash = window.location.hash || (part ? `#${part}` : '')
  window.history.replaceState(window.history.state, '', pathname + window.location.search + hash)
  listeners.forEach((listener) => listener())
}

/** Sets the browser tab title for the current page. */
export function usePageTitle(title: string) {
  useEffect(() => {
    document.title = title
  }, [title])
}
