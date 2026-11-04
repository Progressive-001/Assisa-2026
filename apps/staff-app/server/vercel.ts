import type { IncomingMessage, ServerResponse } from 'node:http'
import { apiHandler, keysFromEnv } from './voiceProxy.ts'

// The API as one Vercel Function. Every /api/… request is sent here (see scripts/vercel-output.mjs,
// which bundles this file and lays out the deployment), and handled exactly as on a laptop.
// One function for everything, so the guest caps and demo step counts share one memory.
// Settings (the keys) come from the project's environment variables on Vercel.

const handle = apiHandler(keysFromEnv(process.env))

export default function api(req: IncomingMessage, res: ServerResponse) {
  // The route rewrites /api/<path> to /api?__path=<path>: put the original path back.
  const url = new URL(req.url ?? '/', 'http://local')
  const path = url.searchParams.get('__path')
  if (path !== null) {
    url.searchParams.delete('__path')
    req.url = `/api/${path}${url.search}`
  }
  handle(req, res, () => {
    res.statusCode = 404
    res.setHeader('Content-Type', 'application/json')
    res.end(JSON.stringify({ error: 'Not found' }))
  })
}
