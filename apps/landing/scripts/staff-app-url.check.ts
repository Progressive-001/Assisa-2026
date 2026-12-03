// A quick check of the rule in staff-app-url.ts. Run: npm run check:staff-url --workspace=@assisa/landing

import assert from 'node:assert/strict'
import { staffAppUrlProblem } from './staff-app-url.ts'

const address = 'https://assisa-staff.vercel.app/'

assert.equal(staffAppUrlProblem({}), null, 'a local or CI build, nothing set, must pass')
assert.equal(staffAppUrlProblem({ VERCEL_ENV: 'preview' }), null, 'a preview deploy without it must pass')
assert.equal(staffAppUrlProblem({ VERCEL_ENV: 'production', VITE_STAFF_APP_URL: address }), null, 'production with it must pass')
assert.match(staffAppUrlProblem({ VERCEL_ENV: 'production' }) ?? '', /VITE_STAFF_APP_URL is not set/, 'production without it must stop')
assert.match(staffAppUrlProblem({ VERCEL_ENV: 'production', VITE_STAFF_APP_URL: '  ' }) ?? '', /not set/, 'a blank value counts as missing')
assert.match(staffAppUrlProblem({ VERCEL_ENV: 'production', VITE_STAFF_APP_URL: '/staff/' }) ?? '', /not set/, 'a path alone is not a web address')
assert.match(staffAppUrlProblem({ VERCEL_ENV: 'production', VITE_STAFF_APP_URL: 'assisa-staff.vercel.app/' }) ?? '', /not set/, 'a host with no https:// is not a web address')

console.log('staff-app-url: all checks passed')
