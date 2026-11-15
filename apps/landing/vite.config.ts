import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

// The website mounts the staff app's kiosk for its demo, which pulls in its voice code. One part of
// that must not ship here: the Whisper client starts a worker that imports the model runtime, and
// Vite copies its ~22 MB of WebAssembly into this site's build even though the demo — which refuses
// every request — can never run it. So the site build swaps that one file for a stand-in of the same
// shape. The staff app, where private listening really is offered, is untouched.
const WHISPER_CLIENT = fileURLToPath(
  new URL('../staff-app/src/features/voice/stt/whisperClient.ts', import.meta.url),
)
const WHISPER_STUB = fileURLToPath(
  new URL('./src/ui/organisms/kiosk/whisperClient.stub.ts', import.meta.url),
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
  plugins: [noWhisperInSite(), react()],
  server: {
    host: '0.0.0.0',
    allowedHosts: true,
  },
  preview: {
    host: '0.0.0.0',
    allowedHosts: true,
  },
})
