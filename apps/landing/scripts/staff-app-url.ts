// "Sign in", "Try the demo" and the contact form all go through the staff app's address
// (VITE_STAFF_APP_URL, read in src/app/config.ts). If it is missing on the live site, those three
// quietly point at a path that does not exist. So a production deploy on Vercel (VERCEL_ENV is
// "production") refuses to build without it. Local builds, CI and preview deploys do not set it and
// are not stopped.

import type { Plugin } from 'vite'

type Env = { VITE_STAFF_APP_URL?: string; VERCEL_ENV?: string }

/** A plain sentence saying what is wrong, or null when the build may go on. */
export function staffAppUrlProblem(env: Env): string | null {
  if (env.VERCEL_ENV !== 'production') return null
  const url = env.VITE_STAFF_APP_URL?.trim() ?? ''
  if (/^https?:\/\//.test(url) && URL.canParse(url)) return null
  return (
    'The build was stopped: VITE_STAFF_APP_URL is not set to a full web address (https://…). On the live site it is the address of the staff app, ' +
    'and without it "Sign in", "Try the demo" and the contact form do not work. ' +
    'Add it in the Vercel project (Settings, Environment Variables, Production), ending in /, then deploy again.'
  )
}

/** Stops a production build that has no staff app address. */
export function requireStaffAppUrl(): Plugin {
  return {
    name: 'assisa-site:require-staff-app-url',
    apply: 'build',
    configResolved(config) {
      const problem = staffAppUrlProblem({
        VITE_STAFF_APP_URL: config.env.VITE_STAFF_APP_URL,
        VERCEL_ENV: process.env.VERCEL_ENV,
      })
      if (problem) throw new Error(problem)
    },
  }
}
