// Where "Sign in" sends staff. Set VITE_STAFF_APP_URL for each deployment;
// in development it points at the staff app's dev server (apps/staff-app, port 5174).
export const STAFF_APP_URL: string =
  import.meta.env.VITE_STAFF_APP_URL || (import.meta.env.DEV ? 'http://localhost:5174/' : '/staff/')
