import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, loadEnv } from 'vite'
import { keysFromEnv, voiceProxy } from './server/voiceProxy.ts'
import { listeningRuntime } from './server/listeningRuntime.ts'
import { formFirstMount } from './vite-plugin-form-first.ts'

// Cross-origin isolation lets private listening (Whisper, on the laptop) use every processor core
// (multi-threaded WebAssembly), which makes it several times faster. "credentialless" still allows
// downloading the model from Hugging Face. Production hosting must send the same two headers.
const ISOLATION = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'credentialless',
}

// The oldest browsers Assisa runs on. Safari and iOS 16.4 is the floor: every iPhone from the 8 on and
// every iPad from 2017 on can have it, and the app's code needs it (it reads answers with patterns
// Safari learnt in 16.4, and its styles mix colours and size the paper form to its box, which Safari
// learnt in 16.2 and 16.0). Named here rather than left to Vite's default, so a new Vite can't
// quietly raise it. An older browser is told plainly to update (index.html), never left on the loader.
const BROWSERS = ['es2022', 'safari16.4', 'ios16.4', 'chrome111', 'edge111', 'firefox114']

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // Voice keys are read here, on the server side only (no VITE_ prefix, so they never reach the
  // browser). Put them in apps/staff-app/.env.local, which git ignores. VOICE_MOCK=1 = practice mode:
  // no provider is called and no credit is spent (used by automated tests). GUEST_LIMITS=off lifts the
  // guest demo's hourly caps on this machine only (for the owner's own testing; never on a public server).
  const env = loadEnv(mode, process.cwd(), '')
  return {
    // The last one mounts the form-first screen (apps/form-first) at /form-first, so the kiosk hands a
    // form over to it on the same address — in dev, and in a build.
    plugins: [react(), tailwindcss(), voiceProxy(keysFromEnv(env)), listeningRuntime(), formFirstMount()],
    // The code and the styles are both written out for those browsers (prefixes added where Safari needs them).
    // `base: './'` keeps every asset reference relative, so the same build is served at / (its own
    // project) and at /staff/ (inside the landing site's deployment).
    build: { target: BROWSERS, cssTarget: BROWSERS },
    base: './',
    // Private listening runs in a Web Worker that loads code on demand, which needs ES-module workers.
    worker: { format: 'es' },
    // Prebundling the model runtime breaks its WebAssembly loading in dev.
    // pdf.js and Tesseract are loaded only when a form is uploaded. Found that late, Vite rebuilds its cache and
    // refuses the first load, so the PDF couldn't be opened. Bundle it at the start instead.
    optimizeDeps: { exclude: ['@huggingface/transformers'], include: ['pdfjs-dist', 'tesseract.js'] },
    server: {
      headers: ISOLATION,
      // 5174 so it can run beside the landing site (5173); the landing "Sign in" link points here in dev.
      port: 5174,
      host: '0.0.0.0',
      allowedHosts: true,
    },
    preview: {
      headers: ISOLATION,
      host: '0.0.0.0',
      allowedHosts: true,
      // The app is a single page behind a history router: its own routes are index.html, as Vercel's
      // static deployment answers them. The form-first screen is mounted at /form-first (plugin below).
      port: 4173,
    },
  }
})
