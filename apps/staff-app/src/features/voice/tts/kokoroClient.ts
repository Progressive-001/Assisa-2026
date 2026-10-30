import { createStore } from '../modelStatus'
import type { ModelStatus } from '../types'

// The page's side of the Kokoro worker: load once, then turn text into audio.

export const kokoroStatus = createStore<ModelStatus>({ state: 'idle' })

/** How the natural voice is performing on this device, for the settings panel and the speed guard. */
export type KokoroSpeed = { device: 'gpu' | 'cpu' | null; lastMs: number | null; slowCount: number }
export const kokoroSpeed = createStore<KokoroSpeed>({ device: null, lastMs: null, slowCount: 0 })

type Audio = { samples: Float32Array; rate: number }
type Out =
  | { type: 'progress'; progress: number }
  | { type: 'ready'; device: 'gpu' | 'cpu' }
  | { type: 'audio'; id: number; samples: Float32Array; rate: number; ms: number }
  | { type: 'error'; id?: number; message: string }

let worker: Worker | null = null
let nextId = 1
const waiting = new Map<number, { resolve: (a: Audio) => void; reject: (e: Error) => void }>()

function getWorker() {
  if (worker) return worker
  worker = new Worker(new URL('./kokoro.worker.ts', import.meta.url), { type: 'module' })
  worker.addEventListener('message', (event: MessageEvent<Out>) => {
    const msg = event.data
    if (msg.type === 'progress') kokoroStatus.set({ state: 'loading', progress: msg.progress })
    else if (msg.type === 'ready') {
      kokoroStatus.set({ state: 'ready' })
      kokoroSpeed.set({ ...kokoroSpeed.get(), device: msg.device })
    } else if (msg.type === 'audio') {
      kokoroSpeed.set({ ...kokoroSpeed.get(), lastMs: msg.ms })
      waiting.get(msg.id)?.resolve({ samples: msg.samples, rate: msg.rate })
      waiting.delete(msg.id)
    } else if (msg.type === 'error') {
      if (msg.id === undefined) kokoroStatus.set({ state: 'error', message: msg.message })
      else {
        waiting.get(msg.id)?.reject(new Error(msg.message))
        waiting.delete(msg.id)
      }
    }
  })
  return worker
}

/** Start downloading the voice in the background (safe to call many times). */
export function loadKokoro() {
  const s = kokoroStatus.get().state
  if (s === 'loading' || s === 'ready') return
  kokoroStatus.set({ state: 'loading', progress: 0 })
  getWorker().postMessage({ type: 'load' })
}

export function generate(text: string, voice: string): Promise<Audio> {
  const id = nextId++
  return new Promise((resolve, reject) => {
    waiting.set(id, { resolve, reject })
    getWorker().postMessage({ type: 'generate', id, text, voice })
  })
}

/** Drop everything still waiting to be spoken. */
export function cancelAll() {
  if (!worker) return
  worker.postMessage({ type: 'cancel', upTo: nextId - 1 })
  waiting.forEach((w) => w.reject(new Error('cancelled')))
  waiting.clear()
}

/** The natural voice took too long for a live conversation (the browser voice spoke instead). */
export function noteSlow() {
  const s = kokoroSpeed.get()
  kokoroSpeed.set({ ...s, slowCount: s.slowCount + 1 })
}
