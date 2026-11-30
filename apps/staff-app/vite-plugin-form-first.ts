import { createReadStream, existsSync, statSync } from 'node:fs'
import { request, type ServerResponse } from 'node:http'
import { extname, join, normalize } from 'node:path'
import type { Plugin } from 'vite'

// The form-first screen (apps/form-first) is its own app: its own build, its own address, its own
// Vercel project. The kiosk hands a form over to it (features/guest/formFirst.ts), and the two are on
// one origin here so that a link between them is a path, not a hop between hosts:
//
//   /form-first/try   the form-first app's /try   (the A4 form as the whole screen)
//   /form-first/staff its /staff                  (the staff desk that receives the form)
//
// In dev the form-first app's dev server mounts here too, so it reloads as it is edited. In a build
// the app must be built first (`npm run build:vercel` does): its `dist` is served here under the same
// prefix, with its index.html for the two routes it answers, and its own assets beside it.
//
// A missing build is not a broken kiosk: `/form-first/…` answers 404 with the one instruction that
// fixes it, and the kiosk's own fill still takes every form it is given.

const PREFIX = '/form-first'
const DEV_PORT = 5176
const ROUTES = new Set(['/try', '/staff'])

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.map': 'application/json; charset=utf-8',
}

/** The build's directory, or '' when it has not been built. */
const distOf = (root: string) => {
  const dist = join(root, '../../apps/form-first/dist')
  return existsSync(join(dist, 'index.html')) ? dist : ''
}

const send = (res: ServerResponse, file: string, code = 200) => {
  res.statusCode = code
  res.setHeader('Content-Type', TYPES[extname(file)] ?? 'application/octet-stream')
  res.setHeader('Cache-Control', 'no-cache')
  createReadStream(file).pipe(res)
}

export function formFirstMount(): Plugin {
  return {
    name: 'assisa-form-first-mount',
    configureServer(server) {
      // A dev server of its own respects the prefix too, so the same /form-first/try loads either way.
      server.middlewares.use(PREFIX, (req, res) => {
        // Forwarded to the form-first dev server with the prefix kept: it runs with
        // `base: '/form-first/'` (apps/form-first/vite.config.ts), so it serves itself there.
        const proxied = request(
          { host: '127.0.0.1', port: DEV_PORT, path: PREFIX + (req.url ?? '/'), method: req.method, headers: { ...req.headers, host: `localhost:${DEV_PORT}` } },
          (upstream) => {
            res.writeHead(upstream.statusCode ?? 502, upstream.headers)
            upstream.pipe(res)
          }
        )
        proxied.on('error', () => {
          res.statusCode = 502
          res.setHeader('Content-Type', 'text/plain; charset=utf-8')
          res.end(
            'The form-first screen is not running. Start it beside this one:\n\n' +
              '  npm run dev:form-first\n\n' +
              'and reload.'
          )
        })
        req.pipe(proxied)
      })
    },
    configurePreviewServer(server) {
      server.middlewares.use(PREFIX, (req, res, next) => {
        const dist = distOf(server.config.root)
        if (!dist) {
          res.statusCode = 404
          res.setHeader('Content-Type', 'text/plain; charset=utf-8')
          res.end(
            'The form-first screen has not been built. Build it, then reload:\n\n' +
              '  npm run build:form-first\n'
          )
          return
        }
        const path = decodeURIComponent((req.url ?? '/').split('?')[0])
        // Its own files: /form-first/assets/…, /form-first/favicon.svg, the source listing.
        const file = normalize(join(dist, path))
        if (!file.startsWith(dist)) return next()
        if (existsSync(file) && statSync(file).isFile()) return send(res, file)
        // Its two routes (and anything else it would route itself): its index.html.
        if (path === '/' || ROUTES.has(path)) return send(res, join(dist, 'index.html'))
        return next()
      })
    },
  }
}
