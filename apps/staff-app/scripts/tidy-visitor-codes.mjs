// One-off: removes the visitor codes made before they had a secret key, and brings old all-time
// totals down to 3 years (server/tidyVisitorCodes.ts). Run it once, after the change that keys the
// codes is deployed:
//
//   npm run tidy:visitor-codes             shows what it would do, changes nothing
//   npm run tidy:visitor-codes -- --apply  does it
//
// It needs the live site's Upstash settings: UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN
// (or KV_REST_API_URL and KV_REST_API_TOKEN), from the environment or apps/staff-app/.env.local.
// It prints counts only, never a key's value.

import { existsSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { runnerImport } from 'vite'

const here = dirname(fileURLToPath(import.meta.url))
const { module: tidy } = await runnerImport(resolve(here, '../server/tidyVisitorCodes.ts'), { configFile: false, logLevel: 'error' })
const { values: args } = parseArgs({ options: { apply: { type: 'boolean', default: false } } })

// Only the Upstash settings are taken from .env.local.
const env = { ...process.env }
const local = resolve(here, '../.env.local')
if (existsSync(local)) {
  for (const line of readFileSync(local, 'utf8').split(/\r?\n/)) {
    const m = /^\s*(UPSTASH_REDIS_REST_URL|UPSTASH_REDIS_REST_TOKEN|KV_REST_API_URL|KV_REST_API_TOKEN)\s*=\s*"?([^"\s]+)"?\s*$/.exec(line)
    if (m && !env[m[1]]) env[m[1]] = m[2]
  }
}
const url = env.UPSTASH_REDIS_REST_URL || env.KV_REST_API_URL
const token = env.UPSTASH_REDIS_REST_TOKEN || env.KV_REST_API_TOKEN
if (!url || !token) {
  console.error('\n  No Upstash settings found. Set UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN (Vercel → Settings → Environment Variables, or the Upstash console), then run it again.\n')
  process.exit(1)
}

try {
  const { oldCodes, totals } = await tidy.tidyVisitorCodes(tidy.upstashRedis(url, token), args.apply)
  if (args.apply) {
    console.log(`\n  Done. Removed ${oldCodes} old visitor code${oldCodes === 1 ? '' : 's'}; ${totals} all-time total${totals === 1 ? '' : 's'} now kept at most 3 years.\n`)
  } else {
    console.log(`\n  Found ${oldCodes} old visitor code${oldCodes === 1 ? '' : 's'} to remove and ${totals} all-time total${totals === 1 ? '' : 's'} to keep at most 3 years.`)
    console.log('  Nothing changed. Run again with --apply to do it.\n')
  }
} catch (e) {
  console.error(`\n  Stopped: ${e instanceof Error ? e.message : String(e)}. Nothing more was changed.\n`)
  process.exit(1)
}
