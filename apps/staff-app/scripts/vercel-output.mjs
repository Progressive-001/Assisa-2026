// Lays out the staff app for Vercel, in Vercel's Build Output format (v3):
//   .vercel/output/static/            the built app (from dist/)
//   .vercel/output/functions/api.func  the API (server/vercel.ts), bundled into one Node function
//   .vercel/output/config.json         routes: /api/… to the function, everything else to the app
// Run after `vite build` (npm run build:vercel). Vercel uses .vercel/output as the deployment.

import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { build } from 'vite'
import { LISTENING_POLICY, LISTENING_WORKER } from './listening-policy.mjs'
import { headerRoutes, inlineScriptHashes } from './security-headers.mjs'

const OUT = '.vercel/output'
const FN = `${OUT}/functions/api.func`

if (!existsSync('dist/index.html')) throw new Error('Run vite build first (dist/ is missing).')
rmSync(OUT, { recursive: true, force: true })

// 1. The app itself, as static files.
mkdirSync(`${OUT}/static`, { recursive: true })
cpSync('dist', `${OUT}/static`, { recursive: true })

// 1b. The form-first screen (apps/form-first) beside it, at /form-first: the kiosk hands a form over
//     to that screen on the same address (vite-plugin-form-first.ts, features/guest/formFirst.ts).
//     `build:vercel` builds it first. Fail the deployment rather than silently shipping a staff app
//     whose /form-first route falls through to the wrong application shell.
const FORM_FIRST = '../form-first/dist'
if (!existsSync(`${FORM_FIRST}/index.html`)) {
  throw new Error('form-first build is missing; run `npm run build:form-first` before packaging Vercel output.')
}
cpSync(FORM_FIRST, `${OUT}/static/form-first`, { recursive: true })

// 2. The API: server/vercel.ts and everything it uses, in one file (Node's own modules stay outside).
await build({
  configFile: false,
  publicDir: false,
  logLevel: 'warn',
  ssr: { noExternal: true },
  build: {
    ssr: 'server/vercel.ts',
    outDir: FN,
    emptyOutDir: true,
    target: 'node20',
    minify: false,
    rollupOptions: { output: { format: 'es', entryFileNames: 'index.mjs' } },
  },
})
writeFileSync(`${FN}/package.json`, JSON.stringify({ type: 'module' }, null, 2))
writeFileSync(
  `${FN}/.vc-config.json`,
  JSON.stringify(
    {
      runtime: 'nodejs22.x',
      handler: 'index.mjs',
      launcherType: 'Nodejs',
      shouldAddHelpers: false,
      supportsResponseStreaming: true,
      maxDuration: 60,
    },
    null,
    2,
  ),
)

// 3. Routes. The security headers (scripts/security-headers.mjs) go on everything: the page policy is
// report-only for now. Its two inline scripts are allowed by hash, read from the built index.html.
// Cross-origin isolation (COOP/COEP, in the same set) lets private listening (Whisper) use every core.
// The listening model's runtime is in the build (dist/models/ort, server/listeningRuntime.ts).
writeFileSync(
  `${OUT}/config.json`,
  JSON.stringify(
    {
      version: 3,
      routes: [
        ...headerRoutes(inlineScriptHashes(readFileSync('dist/index.html', 'utf8'))),
        // The on-device listening thread may reach this app and Hugging Face (for the model) only.
        { src: LISTENING_WORKER, headers: { 'Content-Security-Policy': LISTENING_POLICY }, continue: true },
        // Her recordings (public/voice): generic lines and pieces, nothing of anyone's, so a tablet may
        // keep them (a day, then checked again in the background). Their list is checked every time.
        { src: '^/voice/\\w+\\.(pcm|adpcm)$', headers: { 'Cache-Control': 'public, max-age=86400, stale-while-revalidate=604800' }, continue: true },
        { src: '^/voice/index\\.json$', headers: { 'Cache-Control': 'no-cache' }, continue: true },
        // The install-as-app manifest, with the type phones expect.
        { src: '^/manifest\\.webmanifest$', headers: { 'Content-Type': 'application/manifest+json' }, continue: true },
        { src: '^/api/(.*)$', dest: '/api?__path=$1' },
        { handle: 'filesystem' },
        // The form-first app is a second SPA mounted under /form-first. Once real assets have been
        // served by the filesystem, route its deep links (/form-first/try and /form-first/staff) to
        // its own index—not the staff app's index.html.
        { src: '^/form-first(?:/.*)?$', dest: '/form-first/index.html' },
        // The app's own pages (/try, /requests…) are all index.html.
        { src: '/(.*)', dest: '/index.html' },
      ],
    },
    null,
    2,
  ),
)
console.log('Vercel output ready: .vercel/output (static app + one API function)')
