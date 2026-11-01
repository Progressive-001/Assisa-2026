import { useEffect, useSyncExternalStore } from 'react'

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

function scrollToHash(hash: string, behavior: ScrollBehavior) {
  const target = hash ? document.getElementById(decodeURIComponent(hash.slice(1))) : null
  if (target) target.scrollIntoView({ behavior })
  else window.scrollTo({ top: 0, behavior })
}

export function navigate(to: string) {
  const url = new URL(to, window.location.href)
  const samePage = url.pathname === window.location.pathname

  if (samePage) {
    if (url.hash !== window.location.hash) window.history.pushState(null, '', url)
    scrollToHash(url.hash, 'smooth')
    return
  }

  window.history.pushState(null, '', url)
  listeners.forEach((listener) => listener())
  // Wait for the new page to render, then jump (no glide across a page change).
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      scrollToHash(url.hash, 'instant')
      if (!url.hash) document.getElementById('main')?.focus({ preventScroll: true })
    }),
  )
}

/** Sets the browser tab title for the current page. */
export function usePageTitle(title: string) {
  useEffect(() => {
    document.title = title
  }, [title])
}
