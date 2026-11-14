// The public site (the landing app), for links out of the demo: "Exit", "Back to the site", and the
// privacy page. A visitor must never land on the staff sign-in by leaving the demo, so the site's
// address is found in this order:
//   1. the one set for this deployment (VITE_SITE_URL);
//   2. else the site the visitor came from (they tapped "Try the demo" there);
//   3. else, in development, the landing app's own server;
//   4. else it isn't known: "Exit" starts the demo again, and the privacy link is left out.

/** The home page of the other site the visitor came from; none if they came from this app, or the
 *  browser doesn't say. */
export function cameFrom(referrer: string, here: string): string {
  try {
    if (!referrer) return ''
    const from = new URL(referrer)
    return from.origin === new URL(here).origin ? '' : `${from.origin}/`
  } catch {
    return ''
  }
}

/** The public site's address (see the order above); '' when it isn't known. */
export function siteFrom(o: { set?: string; referrer: string; here: string; dev: boolean }): string {
  return o.set || cameFrom(o.referrer, o.here) || (o.dev ? 'http://localhost:5173/' : '')
}

/** Where "Back to the site" goes; '' when the site isn't known. Set VITE_SITE_URL for each deployment. */
export const SITE_URL: string = siteFrom({
  set: import.meta.env.VITE_SITE_URL,
  referrer: typeof document === 'undefined' ? '' : document.referrer,
  here: typeof location === 'undefined' ? 'http://localhost/' : location.href,
  dev: import.meta.env.DEV,
})

/** Where the demo's "Exit" goes: the site; or, when it isn't known, the demo again from its welcome
 *  (never this app's front door, which is the staff sign-in). */
export const exitUrl = (site: string = SITE_URL, here: string = typeof location === 'undefined' ? '/try' : location.pathname) => site || here

/** The site's privacy page: what the forms and the demo do with a visitor's details. '' when the
 *  site isn't known (the link is left out; the line above it still says what happens). */
export const privacyUrl = (site: string = SITE_URL) => (site ? `${site.replace(/\/?$/, '/')}privacy` : '')
