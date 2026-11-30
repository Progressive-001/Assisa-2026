import { lazy, type ComponentType, type LazyExoticComponent } from 'react'
import { NOT_FOUND_PAGE, findSitePage, type ScreenName, type SitePage } from '../data/pages'
import { ASSISA_AGENT } from '../data/products'
import { findSolution, type Solution } from '../data/solutions'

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
const plain: Record<Exclude<ScreenName, 'solution'>, Screen<object>> = {
  landing: screen(() => import('../ui/screens/LandingScreen').then((m) => m.default)),
  assisaAgent: screen(() => import('../ui/screens/AssisaAgentScreen').then((m) => m.default)),
  conversation: screen(() => import('../ui/screens/ConversationScreen').then((m) => m.default)),
  filing: screen(() => import('../ui/screens/FilingScreen').then((m) => m.default)),
  solutionsIndex: screen(() => import('../ui/screens/SolutionScreen').then((m) => m.SolutionsIndexScreen)),
  security: screen(() => import('../ui/screens/SecurityScreen').then((m) => m.default)),
  pilot: screen(() => import('../ui/screens/PilotScreen').then((m) => m.default)),
  company: screen(() => import('../ui/screens/CompanyScreen').then((m) => m.default)),
  faq: screen(() => import('../ui/screens/SimpleScreens').then((m) => m.FaqScreen)),
  contact: screen(() => import('../ui/screens/SimpleScreens').then((m) => m.ContactScreen)),
  privacy: screen(() => import('../ui/screens/PrivacyScreen').then((m) => m.default)),
  notFound: screen(() => import('../ui/screens/SimpleScreens').then((m) => m.NotFoundScreen)),
}
const solutionPage = screen<{ solution: Solution }>(() => import('../ui/screens/SolutionScreen').then((m) => m.SolutionScreen))

// Addresses that have moved. A link someone shared keeps working: the page opens straight away and the
// address bar is corrected, keeping the part after "#" (so /product#staff still lands on the staff console).
// vercel.json redirects the same addresses, for a visitor (or a program) arriving on one from outside.
const MOVED: Record<string, string> = {
  '/product': ASSISA_AGENT.to,
  // Until there is a second product, "Products" is the one product's page.
  '/products': ASSISA_AGENT.to,
}

/** The page an address means: "/company/" is "/company", and a moved address is its new one. */
export function pagePath(pathname: string) {
  const asked = pathname.replace(/\/+$/, '') || '/'
  return MOVED[asked] ?? asked
}

/** What to draw for a page's path (as `pagePath` gives it). An unknown path gets the "not found" screen. */
export type Found = { page: SitePage } & (
  | { kind: 'page'; screen: Screen<object> }
  | { kind: 'solution'; screen: Screen<{ solution: Solution }>; solution: Solution }
  | { kind: 'not-found'; screen: Screen<object> }
)

export function findPage(path: string): Found {
  const page = findSitePage(path)
  if (!page) return { kind: 'not-found', screen: plain.notFound, page: NOT_FOUND_PAGE }
  if (page.screen !== 'solution') return { kind: 'page', screen: plain[page.screen], page }
  const solution = findSolution(page.solution ?? '')
  return solution ? { kind: 'solution', screen: solutionPage, solution, page } : { kind: 'not-found', screen: plain.notFound, page: NOT_FOUND_PAGE }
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
