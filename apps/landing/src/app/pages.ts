import { lazy, type ComponentType, type LazyExoticComponent } from 'react'
import { MOVED_PAGES, NOT_FOUND_PAGE, findSitePage, type ScreenName, type SitePage } from '../data/pages'

// Which screen each address shows. The addresses are the list in data/pages.ts; this file fetches
// each one's screen on its own, when its page is first asked for, so a visitor to /privacy downloads
// the privacy page and not the home page's demo. PageView.tsx draws what this file finds.

/** A screen fetched on demand. */
export type Screen<P> = {
  /** Starts (or joins) the download without drawing anything. */
  preload: () => Promise<unknown>
  /** The screen itself, once its code is in: drawn straight away, like any other component. */
  ready: () => ComponentType<P> | undefined
  /** The screen through React's `lazy`, for a page drawn before its code has arrived. */
  waiting: LazyExoticComponent<ComponentType<P>>
}

function screen<P>(load: () => Promise<ComponentType<P>>): Screen<P> {
  let asked: Promise<{ default: ComponentType<P> }> | undefined
  let loaded: ComponentType<P> | undefined
  const once = () =>
    (asked ??= load().then(
      (component) => {
        loaded = component
        return { default: component }
      },
      (error: unknown) => {
        // A failed download is not kept: the next ask tries again.
        asked = undefined
        throw error
      },
    ))
  return { preload: once, ready: () => loaded, waiting: lazy(once) }
}

// One loader for each screen named in the list of pages. (The file names are spelled out here, not
// built from the list, so the bundler can see them and give each its own file.)
const plain: Record<ScreenName, Screen<object>> = {
  landing: screen(() => import('../ui/screens/LandingScreen').then((m) => m.default)),
  assisaAgent: screen(() => import('../ui/screens/AssisaAgentScreen').then((m) => m.default)),
  solutions: screen(() => import('../ui/screens/SolutionsScreen').then((m) => m.default)),
  security: screen(() => import('../ui/screens/SecurityScreen').then((m) => m.default)),
  pilot: screen(() => import('../ui/screens/PilotScreen').then((m) => m.default)),
  company: screen(() => import('../ui/screens/CompanyScreen').then((m) => m.default)),
  faq: screen(() => import('../ui/screens/SimpleScreens').then((m) => m.FaqScreen)),
  contact: screen(() => import('../ui/screens/SimpleScreens').then((m) => m.ContactScreen)),
  privacy: screen(() => import('../ui/screens/PrivacyScreen').then((m) => m.default)),
  notFound: screen(() => import('../ui/screens/SimpleScreens').then((m) => m.NotFoundScreen)),
}

// Addresses that have moved (the list is in data/pages.ts). A link someone shared keeps working: the
// page opens straight away and the address bar is corrected. The part after "#" is the part of the new
// page that took over (so /products/assisa-agent/filing lands on the routes), unless the link names one.
// vercel.json redirects the same addresses, for a visitor (or a program) arriving on one from outside.

/** Where an address that has moved goes now, with the part after "#" if it has one. Nothing for a current page. */
export function movedTo(pathname: string): string | undefined {
  return MOVED_PAGES[pathname.replace(/\/+$/, '') || '/']
}

/** The page an address means: "/company/" is "/company", and a moved address is its new one. */
export function pagePath(pathname: string) {
  const asked = pathname.replace(/\/+$/, '') || '/'
  return movedTo(asked)?.split('#')[0] ?? asked
}

/** What to draw for a page's path (as `pagePath` gives it). An unknown path gets the "not found" screen. */
export type Found = { page: SitePage; screen: Screen<object> }

export function findPage(path: string): Found {
  const page = findSitePage(path) ?? NOT_FOUND_PAGE
  return { screen: plain[page.screen], page }
}

/** Starts fetching the screen for an address, e.g. when a link to it is pointed at. Never throws. */
export function preloadPage(pathname: string): Promise<boolean> {
  return findPage(pagePath(pathname))
    .screen.preload()
    .then(
      () => true,
      () => false,
    )
}
