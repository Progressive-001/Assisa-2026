// Every page of the site, in one list.
//
// The list is used three ways, so they cannot disagree:
//   · the app shows the screen each address names (app/pages.ts) and sets the browser tab's title;
//   · the build writes one HTML file per page whose <head> already carries that page's title,
//     description, canonical link and share-preview tags (scripts/site-pages.ts): programs that fetch
//     a shared link to draw its preview, and search engines, do not run the page's code, so what they
//     read has to be in the HTML they are sent;
//   · sitemap.xml lists the same addresses.
//
// Titles are the ones the pages have always set. Each description is the page's own opening words
// (its hero's lede): when a page's lede changes, change it here too. Nothing here is a new claim.
//
// This file is also read by the build (vite.config.ts), which runs in Node: keep it plain data, and
// keep the ".ts" on its imports.

import { ASSISA_AGENT } from './products.ts'
import { SOLUTIONS } from './solutions.ts'

/** The screens, and the file under src/ui/screens each one lives in. */
export const SCREEN_FILES = {
  landing: 'LandingScreen',
  assisaAgent: 'AssisaAgentScreen',
  solutions: 'SolutionsScreen',
  security: 'SecurityScreen',
  pilot: 'PilotScreen',
  company: 'CompanyScreen',
  faq: 'SimpleScreens',
  contact: 'SimpleScreens',
  privacy: 'PrivacyScreen',
  notFound: 'SimpleScreens',
} as const

export type ScreenName = keyof typeof SCREEN_FILES

export type SitePage = {
  /** The address, without a trailing slash ("/" for the home page). */
  path: string
  screen: ScreenName
  /** The browser tab's title, and the title of a shared link. */
  title: string
  /** One or two sentences under the title of a shared link and a search result. */
  description: string
}

export const SITE_PAGES: SitePage[] = [
  {
    path: '/',
    screen: 'landing',
    title: 'Assisa: Assisa Agent fills bank forms by voice or text',
    description: 'Customers say what they need. Assisa Agent fills the form. Our first product, built for bank branches. Customers speak or type, then confirm the form. Your staff review it.',
  },
  {
    path: ASSISA_AGENT.to,
    screen: 'assisaAgent',
    title: 'Assisa Agent · Assisa',
    description: 'Our first product sits between your customers and your forms. Staff guide the request, customers explain it in their own words, and Assisa Agent turns it into the exact information your process requires, confirmed before it is sent.',
  },
  {
    path: '/solutions',
    screen: 'solutions',
    title: 'Solutions · Assisa',
    description: 'Banks are our first pilot. The same assisted-service layer is designed for any institution where people must fill a form before they can get help.',
  },
  {
    path: '/security',
    screen: 'security',
    title: 'Security · Assisa',
    description: 'Built for your security, privacy and compliance teams. Here is what it does, what it never asks for, and what must be in place before any real customer data is used.',
  },
  {
    path: '/pilot',
    screen: 'pilot',
    title: 'Pilot programme · Assisa',
    description: 'No big launch and no new hardware. We start with one type of request in 2–3 branches, on the laptops and tablets they already have. We time your current process first, so you can see exactly what Assisa Agent improves.',
  },
  {
    path: '/company',
    screen: 'company',
    title: 'About · Assisa',
    description: 'Assisa is building an accessibility layer between people and institutions. The institution defines the information it needs. The customer explains what they need. Assisa Agent, our first product, translates between the two.',
  },
  {
    path: '/faq',
    screen: 'faq',
    title: 'FAQ · Assisa',
    description: 'Straight answers on scope, data, identity, languages and what a pilot asks of your team.',
  },
  {
    path: '/contact',
    screen: 'contact',
    title: 'Contact · Assisa',
    description: 'Try Assisa Agent on one real workflow before anything is decided. In a 45-minute working session with your sponsor, compliance and operations leads, we map that workflow and agree what the pilot must prove, before it ever meets a real customer.',
  },
  {
    path: '/privacy',
    screen: 'privacy',
    title: 'Privacy · Assisa',
    description: 'A plain account of what this website and “Try the demo” collect, why, where it goes and how long it is kept.',
  },
]

/**
 * Addresses that used to be pages, and where each one goes now. A link someone shared keeps working:
 * the app opens the new page and corrects the address bar (app/pages.ts), and vercel.json redirects the
 * same addresses for a visitor, or a program, arriving on one from outside. The part after "#" is the
 * part of the new page that took over the old one. `npm run check:links` fails if vercel.json and this
 * list ever differ, or if a destination is not a page.
 */
export const MOVED_PAGES: Record<string, string> = {
  '/product': ASSISA_AGENT.to,
  // Until there is a second product, "Products" is the one product's page.
  '/products': ASSISA_AGENT.to,
  // The two sub-pages became parts of the Assisa Agent page.
  [`${ASSISA_AGENT.to}/conversation`]: `${ASSISA_AGENT.to}#conversation`,
  [`${ASSISA_AGENT.to}/filing`]: `${ASSISA_AGENT.to}#connect`,
  // The sector pages became parts of the one Solutions page.
  ...Object.fromEntries(SOLUTIONS.map((solution) => [`/solutions/${solution.slug}`, solution.status === 'First pilot' ? `/solutions#${solution.slug}` : '/solutions#next'])),
}

/**
 * What an address that is not a page gets: no canonical link, no share preview, and not for search
 * results. The build writes it as 404.html, which the server sends with the status "404".
 */
export const NOT_FOUND_PAGE: SitePage = {
  path: '/404',
  screen: 'notFound',
  title: 'Page not found · Assisa',
  description: 'This page doesn’t exist.',
}

/** The page at a path (without a trailing slash), if there is one. */
export function findSitePage(path: string) {
  return SITE_PAGES.find((page) => page.path === path)
}
