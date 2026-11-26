// The site's public address, written in this one place.
//
// It is the Vercel address for now: a domain of the company's own is being bought. When the site
// moves, change SITE_ORIGIN here and nothing else in this app: every page's canonical link, its
// share-preview tags (Open Graph and Twitter), robots.txt and sitemap.xml are written from it when the
// site is built (see vite.config.ts and scripts/site-pages.ts).
//
// Outside this app, two things name the website's address and must be changed with it: the staff
// app's server only accepts the contact form from addresses it knows (SITE_ORIGINS, a setting on that
// deployment; see apps/staff-app/server/contact.ts), and the link in the repository's README.
//
// No trailing slash.
export const SITE_ORIGIN = 'https://assisa-site.vercel.app'

/** The company's name, as share previews show it beside a link. */
export const SITE_NAME = 'Assisa'

/**
 * The one picture shown when a link to the site is shared: the branch hall from the home page, cut to
 * 1200 × 630 (public/share/v1; made from public/hero/v1/branch-1536.avif). Bump the folder's version
 * if the picture changes, so previews that were cached pick up the new one.
 */
export const SHARE_IMAGE = {
  path: '/share/v1/branch-1200x630.jpg',
  width: 1200,
  height: 630,
  type: 'image/jpeg',
  alt: 'A bank branch hall: a cash counter on the left, customers waiting in rows, three Assisa stations and a form-filling counter on the right, and four service desks in front.',
}

/**
 * Where to write to the company. The privacy notice gives it for questions about a visitor's details,
 * and the contact form gives it when a request could not be sent. One address, changed here.
 */
export const CONTACT_EMAIL = 'emmanueloyerinde881@gmail.com'
