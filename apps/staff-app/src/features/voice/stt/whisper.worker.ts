// Private listening: Whisper runs in a background thread on this laptop, so the audio never
// leaves it. With a usable graphics card it is several times faster; otherwise it runs on the
// processor. The English "base" model downloads once and is then cached.
import { pipeline } from '@huggingface/transformers'
import { probeGpu } from '../gpu'

const MODEL = 'Xenova/whisper-base.en'

type Device = 'webgpu' | 'wasm'
type In = { type: 'load' } | { type: 'transcribe'; id: number; audio: Float32Array }
type Transcriber = (audio: Float32Array, options?: Record<string, unknown>) => Promise<{ text: string } | { text: string }[]>

const post = (msg: unknown) => (self as unknown as Worker).postMessage(msg)

let model: Promise<Transcriber> | null = null
const files = new Map<string, { loaded: number; total: number }>()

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

const create = (device: Device) =>
  pipeline('automatic-speech-recognition', MODEL, { dtype: device === 'webgpu' ? 'fp32' : 'q8', device, progress_callback }) as unknown as Promise<Transcriber>

function load() {
  model ??= (async () => {
    const device: Device = (await probeGpu()) ? 'webgpu' : 'wasm'
    try {
      return await create(device)
    } catch (error) {
      if (device === 'wasm') throw error
      files.clear()
      return create('wasm')
    }
  })()
  return model
}

let queue: Promise<void> = Promise.resolve()

self.addEventListener('message', (event: MessageEvent<In>) => {
  const msg = event.data
  queue = queue.then(async () => {
    try {
      const asr = await load()
      if (msg.type === 'load') {
        post({ type: 'ready' })
        return
      }
      const result = await asr(msg.audio, { chunk_length_s: 30 })
      const text = (Array.isArray(result) ? result.map((r) => r.text).join(' ') : result.text).trim()
      post({ type: 'text', id: msg.id, text })
    } catch (error) {
      if (msg.type === 'load') model = null
      post({ type: 'error', id: msg.type === 'transcribe' ? msg.id : undefined, message: error instanceof Error ? error.message : String(error) })
    }
  })
})
