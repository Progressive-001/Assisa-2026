import { lazy, type ComponentType, type LazyExoticComponent } from 'react'
import { ASSISA_AGENT } from '../data/products'
import { findSolution, type Solution } from '../data/solutions'

// Which screen each address shows. Every screen is fetched on its own, when its page is first asked
// for, so a visitor to /privacy downloads the privacy page and not the home page's demo.
// PageView.tsx draws what this file finds.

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

const landing = screen<object>(() => import('../ui/screens/LandingScreen').then((m) => m.default))
const assisaAgent = screen<object>(() => import('../ui/screens/AssisaAgentScreen').then((m) => m.default))
const security = screen<object>(() => import('../ui/screens/SecurityScreen').then((m) => m.default))
const pilot = screen<object>(() => import('../ui/screens/PilotScreen').then((m) => m.default))
const company = screen<object>(() => import('../ui/screens/CompanyScreen').then((m) => m.default))
const privacy = screen<object>(() => import('../ui/screens/PrivacyScreen').then((m) => m.default))
const faq = screen<object>(() => import('../ui/screens/SimpleScreens').then((m) => m.FaqScreen))
const contact = screen<object>(() => import('../ui/screens/SimpleScreens').then((m) => m.ContactScreen))
const notFound = screen<object>(() => import('../ui/screens/SimpleScreens').then((m) => m.NotFoundScreen))
const solutionsIndex = screen<object>(() => import('../ui/screens/SolutionScreen').then((m) => m.SolutionsIndexScreen))
const solutionPage = screen<{ solution: Solution }>(() => import('../ui/screens/SolutionScreen').then((m) => m.SolutionScreen))

// Addresses that have moved. A link someone shared keeps working: the page opens straight away and the
// address bar is corrected, keeping the part after "#" (so /product#staff still lands on the staff console).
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

const PAGES: Record<string, Screen<object>> = {
  '/': landing,
  [ASSISA_AGENT.to]: assisaAgent,
  '/solutions': solutionsIndex,
  '/security': security,
  '/pilot': pilot,
  '/company': company,
  '/faq': faq,
  '/contact': contact,
  '/privacy': privacy,
}

/** What to draw for a page's path (as `pagePath` gives it). An unknown path gets the "not found" screen. */
export type Found =
  | { kind: 'page'; screen: Screen<object> }
  | { kind: 'solution'; screen: Screen<{ solution: Solution }>; solution: Solution }
  | { kind: 'not-found'; screen: Screen<object> }

export function findPage(path: string): Found {
  // Every key starts with "/", so no built-in property name can be mistaken for a page.
  const known = PAGES[path] as Screen<object> | undefined
  if (known) return { kind: 'page', screen: known }
  const solution = path.startsWith('/solutions/') ? findSolution(path.slice('/solutions/'.length)) : undefined
  if (solution) return { kind: 'solution', screen: solutionPage, solution }
  return { kind: 'not-found', screen: notFound }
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
