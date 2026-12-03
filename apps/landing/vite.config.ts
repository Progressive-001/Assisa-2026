import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, normalizePath, type Plugin } from 'vite'
import { sitePages } from './scripts/site-pages.ts'
import { requireStaffAppUrl } from './scripts/staff-app-url.ts'

// The website mounts the staff app's kiosk for its demo, which pulls in its voice code. One part of
// that must not ship here: the Whisper client starts a worker that imports the model runtime, and
// Vite copies its ~22 MB of WebAssembly into this site's build even though the demo — which refuses
// every request — can never run it. So the site build swaps that one file for a stand-in of the same
// shape. The staff app, where private listening really is offered, is untouched.
// Paths are compared with forward slashes, the way Vite spells a resolved file on every system (on
// Windows the two spellings differed, the swap never happened, and a local build carried the model).
const WHISPER_CLIENT = normalizePath(
  fileURLToPath(new URL('../staff-app/src/features/voice/stt/whisperClient.ts', import.meta.url)),
)
const WHISPER_STUB = normalizePath(
  fileURLToPath(new URL('./src/ui/organisms/kiosk/whisperClient.stub.ts', import.meta.url)),
)

/**
 * Swaps the Whisper client for the stand-in above, wherever it is asked for — it is imported by
 * relative path, so the check is on the resolved file, not on the spelling of the import.
 */
function noWhisperInSite(): Plugin {
  return {
    name: 'assisa-site:no-whisper',
    enforce: 'pre',
    async resolveId(source, importer) {
      if (!importer) return null
      const resolved = await this.resolve(source, importer, { skipSelf: true })
      return resolved?.id === WHISPER_CLIENT ? WHISPER_STUB : null
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  // sitePages: one HTML file per page, each with its own <head>, plus robots.txt and sitemap.xml.
  plugins: [requireStaffAppUrl(), noWhisperInSite(), react(), tailwindcss(), sitePages()],
  server: {
    host: '0.0.0.0',
    allowedHosts: true,
  },
  preview: {
    host: '0.0.0.0',
    allowedHosts: true,
  },
})
