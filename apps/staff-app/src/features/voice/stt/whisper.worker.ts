// Private listening: Whisper runs in a background thread on this tablet or laptop, so the audio
// never leaves it. With a usable graphics card it is several times faster; otherwise it runs on the
// processor.
//
// Where the model comes from (listeningModel.ts): this app's own server first (/models/, optional),
// else Hugging Face, once, then the copy kept on this device. (The public demo, "on-device if capable":
// Hugging Face only. The bank kiosk: our own server only.) Every file is checked against its
// pinned size and SHA-256 before it is used. The WebAssembly it runs on always comes from this app's
// own server (/models/ort/, copied there by the build). In a deployed build this thread may reach
// only this app and Hugging Face (scripts/vercel-output.mjs), and it sends neither audio nor words:
// it only fetches the model's published files. If the model can't be had, it says so and listening
// stays off: the customer types or taps. It never falls back to listening anywhere else.
import { env, pipeline } from '@huggingface/transformers'
import { probeGpu } from '../gpu'
import { backendsFor, MODEL, NOT_AVAILABLE, OWN, OWN_RUNTIME, ownOnlyLatch, pinnedReader, RUN, webSha256, type Device } from './listeningModel'
import { loadBackend, type Transcriber } from './whisperLoad'

type In = { type: 'load'; ownOnly?: boolean; remote?: boolean; wasmOnly?: boolean } | { type: 'own-only' } | { type: 'transcribe'; id: number; audio: Float32Array }

const post = (msg: unknown) => (self as unknown as Worker).postMessage(msg)

let model: Promise<Transcriber> | null = null
// The page found the graphics card unusable (it hung or was lost): this thread is a fresh one, and uses the processor.
let wasmOnly = false
// Where the model ended up running (told to the page with "ready").
let device: Device = 'wasm'
const files = new Map<string, { loaded: number; total: number }>()

const tell = (file: string, loaded: number, total: number) => {
  files.set(file, { loaded, total })
  let sum = 0
  let all = 0
  files.forEach((f) => {
    sum += f.loaded
    all += f.total
  })
  post({ type: 'progress', progress: all ? sum / all : 0 })
}

const progress_callback = (p: { status: string; file?: string; loaded?: number; total?: number }) => {
  if (p.status === 'progress' && p.file && p.total && !files.has(p.file)) tell(p.file, p.loaded ?? 0, p.total)
}

// Once a loader in Bank Privacy Mode has asked for our own server only, every file comes from there, whichever
// load began first.
const ownOnly = ownOnlyLatch()
// The public demo ("on-device if capable"): the model's files come from Hugging Face, not from our own server. It never
// applies once own-only is on (listeningModel.ts), and the demo never asks for own-only.
let remote = false

const create = (device: Device, dtype: 'fp32' | 'q8') =>
  pipeline(RUN.task as 'automatic-speech-recognition', MODEL, { dtype, device, progress_callback }) as unknown as Promise<Transcriber>

/** Is this file really on our own server? A missing file can come back as the app's own page. */
async function onOurServer(path: string): Promise<boolean> {
  try {
    const res = await fetch(path, { method: 'HEAD', cache: 'no-store' })
    return res.ok && !(res.headers.get('Content-Type') ?? '').includes('text/html')
  } catch {
    return false
  }
}

/** The tablet's own copy of the model (the browser's cache), where the browser has one. */
async function deviceCache() {
  try {
    const cache = await caches.open('assisa-listening-model')
    return { match: (key: string) => cache.match(key), put: (key: string, res: Response) => cache.put(key, res) }
  } catch {
    return undefined
  }
}

/** Get every pinned file (checked), and point the library at them and at our own WebAssembly. */
async function prepare(): Promise<void> {
  if (!(await onOurServer(`${OWN_RUNTIME}ort-wasm-simd-threaded.jsep.wasm`))) throw new Error(NOT_AVAILABLE)
  const reader = pinnedReader({ fetch: (url) => fetch(url, { credentials: 'omit' }), sha256: webSha256, cache: await deviceCache(), get ownOnly() { return ownOnly.on }, get remote() { return remote }, onBytes: tell })
  await reader.preload()
  // The library reads the pinned files through the reader, and anything else from our own server
  // only: it never fetches from anywhere by itself.
  env.allowRemoteModels = false
  env.allowLocalModels = true
  env.localModelPath = OWN
  env.useBrowserCache = false
  env.useCustomCache = true
  env.customCache = reader
  const onnx = env.backends.onnx as { wasm?: { wasmPaths?: string } }
  if (onnx.wasm) onnx.wasm.wasmPaths = OWN_RUNTIME
}

function load() {
  model ??= (async () => {
    await prepare()
    post({ type: 'alive' })
    // The graphics card when there is one that answers (WebGPU), else the processor (WebAssembly). The card is
    // created and proved against a clock: a card that hangs is given up on, and the processor takes over.
    const usable = !wasmOnly && (await probeGpu())
    const { asr, backend } = await loadBackend({
      backends: backendsFor(usable),
      create,
      proof: (asr) => asr(new Float32Array(16_000), { chunk_length_s: RUN.chunkLengthS }),
      onStage: () => post({ type: 'alive' }),
    })
    device = backend.device
    // Only which backend it is: never audio, never words.
    console.info('listening backend:', backend.device, backend.dtype)
    return asr
  })()
  return model
}

let queue: Promise<void> = Promise.resolve()

self.addEventListener('message', (event: MessageEvent<In>) => {
  const msg = event.data
  // At once, not in turn: a load already under way must not go to another address from now on.
  if (msg.type === 'own-only' || (msg.type === 'load' && msg.ownOnly)) ownOnly.ask(true)
  if (msg.type === 'load' && msg.remote) remote = true
  if (msg.type === 'load' && msg.wasmOnly) wasmOnly = true
  if (msg.type === 'own-only') return
  queue = queue.then(async () => {
    try {
      const asr = await load()
      if (msg.type === 'load') {
        post({ type: 'ready', device })
        return
      }
      const result = await asr(msg.audio, { chunk_length_s: RUN.chunkLengthS })
      const text = (Array.isArray(result) ? result.map((r) => r.text).join(' ') : result.text).trim()
      post({ type: 'text', id: msg.id, text })
    } catch (error) {
      if (msg.type === 'load') model = null
      post({ type: 'error', id: msg.type === 'transcribe' ? msg.id : undefined, message: error instanceof Error ? error.message : String(error) })
    }
  })
})
