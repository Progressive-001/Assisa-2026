// Where "Sign in" sends staff. Set VITE_STAFF_APP_URL for each deployment (a production build on Vercel stops without it: scripts/staff-app-url.ts);
// in development it points at the staff app's dev server (apps/staff-app, port 5174).
export const STAFF_APP_URL: string =
  import.meta.env.VITE_STAFF_APP_URL || (import.meta.env.DEV ? 'http://localhost:5174/' : '/staff/')

/** "Try the demo": the guest space in the staff app, where visitors try the real assistant for a few
 *  minutes with made-up details, then can plan a trial. */
export const TRY_DEMO_URL: string = `${STAFF_APP_URL.replace(/\/?$/, '/')}try`
