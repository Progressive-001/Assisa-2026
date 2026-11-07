// Lays out the staff app for Vercel, in Vercel's Build Output format (v3):
//   .vercel/output/static/            the built app (from dist/)
//   .vercel/output/functions/api.func  the API (server/vercel.ts), bundled into one Node function
//   .vercel/output/config.json         routes: /api/… to the function, everything else to the app
// Run after `vite build` (npm run build:vercel). Vercel uses .vercel/output as the deployment.

import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { build } from 'vite'

const OUT = '.vercel/output'
const FN = `${OUT}/functions/api.func`

if (!existsSync('dist/index.html')) throw new Error('Run vite build first (dist/ is missing).')
rmSync(OUT, { recursive: true, force: true })

// 1. The app itself, as static files.
mkdirSync(`${OUT}/static`, { recursive: true })
cpSync('dist', `${OUT}/static`, { recursive: true })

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

// 3. Routes. Cross-origin isolation (COOP/COEP) lets private listening (Whisper) use every core.
writeFileSync(
  `${OUT}/config.json`,
  JSON.stringify(
    {
      version: 3,
      routes: [
        {
          src: '/(.*)',
          headers: { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'credentialless' },
          continue: true,
        },
        // The install-as-app manifest, with the type phones expect.
        { src: '^/manifest\\.webmanifest$', headers: { 'Content-Type': 'application/manifest+json' }, continue: true },
        { src: '^/api/(.*)$', dest: '/api?__path=$1' },
        { handle: 'filesystem' },
        // The app's own pages (/try, /requests…) are all index.html.
        { src: '/(.*)', dest: '/index.html' },
      ],
    },
    null,
    2,
  ),
)
console.log('Vercel output ready: .vercel/output (static app + one API function)')
