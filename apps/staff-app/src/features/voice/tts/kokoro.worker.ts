// Runs the Kokoro voice model in a background thread, so the screen never freezes while it speaks.
// With a usable graphics card (WebGPU) it speaks in well under a second per sentence; otherwise it
// falls back to the processor (WebAssembly), which is much slower. The model downloads once from
// Hugging Face and is then cached by the browser.
import { KokoroTTS } from 'kokoro-js'
import { probeGpu } from '../gpu'

const MODEL = 'onnx-community/Kokoro-82M-v1.0-ONNX'

type Device = 'webgpu' | 'wasm'
type In =
  | { type: 'load' }
  | { type: 'generate'; id: number; text: string; voice: string }
  | { type: 'cancel'; upTo: number }

const post = (msg: unknown, transfer: Transferable[] = []) => (self as unknown as Worker).postMessage(msg, transfer)

let model: Promise<KokoroTTS> | null = null
let device: Device = 'wasm'
const files = new Map<string, { loaded: number; total: number }>()

// Report one overall percentage across all the files being downloaded.
const progress_callback = (p: { status: string; file?: string; loaded?: number; total?: number }) => {
  if (p.status === 'progress' && p.file && p.total) {
    files.set(p.file, { loaded: p.loaded ?? 0, total: p.total })
    let loaded = 0
    let total = 0
    files.forEach((f) => {
      loaded += f.loaded
      total += f.total
    })
    post({ type: 'progress', progress: total ? loaded / total : 0 })
  }
}

// The GPU path needs full precision (~330 MB once); the processor path uses the small 8-bit model (~90 MB).
const create = (on: Device) => KokoroTTS.from_pretrained(MODEL, { dtype: on === 'webgpu' ? 'fp32' : 'q8', device: on, progress_callback })

function load() {
  model ??= (async () => {
    device = (await probeGpu()) ? 'webgpu' : 'wasm'
    try {
      return await create(device)
    } catch (error) {
      if (device === 'wasm') throw error
      // The graphics card was reported but can't run the model: use the processor instead.
      device = 'wasm'
      files.clear()
      return create(device)
    }
  })()
  return model
}

// Requests are handled one at a time, in order; cancelled ones are skipped.
let queue: Promise<void> = Promise.resolve()
let cancelledUpTo = 0

self.addEventListener('message', (event: MessageEvent<In>) => {
  const msg = event.data
  if (msg.type === 'cancel') {
    cancelledUpTo = Math.max(cancelledUpTo, msg.upTo)
    return
  }
  queue = queue.then(async () => {
    try {
      if (msg.type === 'load') {
        await load()
        post({ type: 'ready', device: device === 'webgpu' ? 'gpu' : 'cpu' })
        return
      }
      if (msg.id <= cancelledUpTo) return
      const tts = await load()
      const started = performance.now()
      const audio = await tts.generate(msg.text, { voice: msg.voice as 'af_heart' })
      if (msg.id <= cancelledUpTo) return
      const samples = audio.audio as Float32Array
      post({ type: 'audio', id: msg.id, samples, rate: audio.sampling_rate, ms: Math.round(performance.now() - started) }, [samples.buffer])
    } catch (error) {
      if (msg.type === 'load') model = null // allow a retry
      post({ type: 'error', id: msg.type === 'generate' ? msg.id : undefined, message: error instanceof Error ? error.message : String(error) })
    }
  })
})
