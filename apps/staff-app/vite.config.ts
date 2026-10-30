import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import { ttsProxy } from './server/ttsProxy.ts'

// Cross-origin isolation lets the on-device voice models use every processor core (multi-threaded
// WebAssembly), which makes them several times faster. "credentialless" still allows downloading
// the models from Hugging Face. Production hosting must send the same two headers.
const ISOLATION = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'credentialless',
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  // The premium voice's key is read here, on the server side only (no VITE_ prefix, so it never
  // reaches the browser). Put it in apps/staff-app/.env.local, which git ignores.
  plugins: [react(), ttsProxy(loadEnv(mode, process.cwd(), '').GEMINI_API_KEY)],
  // The voice models run in Web Workers that load code on demand, which needs ES-module workers.
  worker: { format: 'es' },
  // Prebundling the model runtime breaks its WebAssembly loading in dev.
  optimizeDeps: { exclude: ['@huggingface/transformers', 'kokoro-js'] },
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
  },
}))
