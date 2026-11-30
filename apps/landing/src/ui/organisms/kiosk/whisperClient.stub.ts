import { createStore } from '../../../../../staff-app/src/features/voice/modelStatus'
import type { ModelStatus } from '../../../../../staff-app/src/features/voice/types'

// The website's stand-in for the staff app's Whisper client (apps/staff-app/src/features/voice/stt/
// whisperClient.ts). The landing build points that file here, in `vite.config.ts`.
//
// Why: the real client starts a worker, and the worker imports the model runtime — about 22 MB of
// WebAssembly that Vite copies into whatever site mounts the kiosk. The website mounts the kiosk for
// its demo, which is built to send nothing anywhere: it refuses `fetch`, so private listening can
// never run there. Shipping the model would bloat the site (and fail its Vercel build) for code that
// cannot execute.
//
// This keeps the same three names the kiosk imports, so nothing else changes. Status stays 'idle' —
// the state the real client is in until someone chooses private listening — and no worker is started.

export const whisperStatus = createStore<ModelStatus>({ state: 'idle' })

export function loadWhisper(_own = false) {
  // Nothing to load on the website: private listening is not offered here.
}

export function transcribe(_audio: Float32Array): Promise<string> {
  return Promise.reject(new Error('Private listening is not available on the website.'))
}
