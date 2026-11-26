import { createStore } from '../modelStatus'
import type { ModelStatus } from '../types'

// The page's side of the Whisper worker: load once, then turn recorded speech into text.

export const whisperStatus = createStore<ModelStatus>({ state: 'idle' })

type Out =
  | { type: 'progress'; progress: number }
  | { type: 'ready' }
  | { type: 'text'; id: number; text: string }
  | { type: 'error'; id?: number; message: string }

let worker: Worker | null = null
let nextId = 1
const waiting = new Map<number, { resolve: (t: string) => void; reject: (e: Error) => void }>()

function getWorker() {
  if (worker) return worker
  worker = new Worker(new URL('./whisper.worker.ts', import.meta.url), { type: 'module' })
  worker.addEventListener('message', (event: MessageEvent<Out>) => {
    const msg = event.data
    if (msg.type === 'progress') whisperStatus.set({ state: 'loading', progress: msg.progress })
    else if (msg.type === 'ready') whisperStatus.set({ state: 'ready' })
    else if (msg.type === 'text') {
      waiting.get(msg.id)?.resolve(msg.text)
      waiting.delete(msg.id)
    } else if (msg.type === 'error') {
      if (msg.id === undefined) whisperStatus.set({ state: 'error', message: msg.message })
      else {
        waiting.get(msg.id)?.reject(new Error(msg.message))
        waiting.delete(msg.id)
      }
    }
  })
  return worker
}

/** Start getting the listening model ready in the background (safe to call many times).
 *  `own`: only from this app's own server, never from anywhere else (Bank Privacy Mode: see
 *  whisper.worker.ts). If its files aren't there, the status says so and stays an error: asking
 *  again won't find them, so it isn't asked again in this visit. */
export function loadWhisper(own = false) {
  const s = whisperStatus.get()
  if (s.state === 'loading' || s.state === 'ready') return
  if (own && s.state === 'error') return
  whisperStatus.set({ state: 'loading', progress: 0 })
  getWorker().postMessage({ type: 'load', own })
}

export function transcribe(audio: Float32Array): Promise<string> {
  const id = nextId++
  return new Promise((resolve, reject) => {
    waiting.set(id, { resolve, reject })
    getWorker().postMessage({ type: 'transcribe', id, audio }, [audio.buffer])
  })
}
