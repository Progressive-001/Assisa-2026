// The public site (the landing app), for links out of the demo.

/** Where "Back to the site" goes. Set VITE_SITE_URL for each deployment. */
export const SITE_URL: string = import.meta.env.VITE_SITE_URL || (import.meta.env.DEV ? 'http://localhost:5173/' : '/')

/** The site's privacy page: what the forms and the demo do with a visitor's details. */
export const privacyUrl = (site: string = SITE_URL) => `${site.replace(/\/?$/, '/')}privacy`
