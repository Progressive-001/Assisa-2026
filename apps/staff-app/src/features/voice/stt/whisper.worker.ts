// Private listening: Whisper runs in a background thread on this tablet or laptop, so the audio
// never leaves it. With a usable graphics card it is several times faster; otherwise it runs on the
// processor.
//
// Where the model comes from (listeningModel.ts): this app's own server first (/models/, optional),
// else Hugging Face, once, then the copy kept on this device. Every file is checked against its
// pinned size and SHA-256 before it is used. The WebAssembly it runs on always comes from this app's
// own server (/models/ort/, copied there by the build). In a deployed build this thread may reach
// only this app and Hugging Face (scripts/vercel-output.mjs), and it sends neither audio nor words:
// it only fetches the model's published files. If the model can't be had, it says so and listening
// stays off: the customer types or taps. It never falls back to listening anywhere else.
import { env, pipeline } from '@huggingface/transformers'
import { probeGpu } from '../gpu'
import { backendsFor, MODEL, NOT_AVAILABLE, OWN, OWN_MODEL, OWN_RUNTIME, ownOnlyLatch, pinnedReader, RUN, webSha256, type Device } from './listeningModel'

type In = { type: 'load'; ownOnly?: boolean } | { type: 'own-only' } | { type: 'transcribe'; id: number; audio: Float32Array }
type Transcriber = (audio: Float32Array, options?: Record<string, unknown>) => Promise<{ text: string } | { text: string }[]>

const post = (msg: unknown) => (self as unknown as Worker).postMessage(msg)

let model: Promise<Transcriber> | null = null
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

/** Get every pinned file (checked), point the library at them and at our own WebAssembly, and say
 *  whether the larger form a graphics card uses is on our own server too (optional). */
async function prepare(): Promise<{ gpu: boolean }> {
  if (!(await onOurServer(`${OWN_RUNTIME}ort-wasm-simd-threaded.jsep.wasm`))) throw new Error(NOT_AVAILABLE)
  const reader = pinnedReader({ fetch: (url) => fetch(url, { credentials: 'omit' }), sha256: webSha256, cache: await deviceCache(), get ownOnly() { return ownOnly.on }, onBytes: tell })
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
  const [bigEncoder, bigDecoder] = await Promise.all([onOurServer(`${OWN_MODEL}onnx/encoder_model.onnx`), onOurServer(`${OWN_MODEL}onnx/decoder_model_merged.onnx`)])
  return { gpu: bigEncoder && bigDecoder }
}

function load() {
  model ??= (async () => {
    const { gpu } = await prepare()
    // The graphics card when there is one that answers (WebGPU), else the processor (WebAssembly).
    let failure: unknown
    for (const { device, dtype } of backendsFor(await probeGpu(), gpu)) {
      try {
        const asr = await create(device, dtype)
        // The card is proved with one second of silence before it is trusted: if it cannot run the model, the processor does.
        if (device === 'webgpu') await asr(new Float32Array(16_000), { chunk_length_s: RUN.chunkLengthS })
        // Only which backend it is: never audio, never words.
        console.info('listening backend:', device, dtype)
        return asr
      } catch (error) {
        failure = error
      }
    }
    throw failure
  })()
  return model
}

let queue: Promise<void> = Promise.resolve()

self.addEventListener('message', (event: MessageEvent<In>) => {
  const msg = event.data
  // At once, not in turn: a load already under way must not go to another address from now on.
  if (msg.type === 'own-only' || (msg.type === 'load' && msg.ownOnly)) ownOnly.ask(true)
  if (msg.type === 'own-only') return
  queue = queue.then(async () => {
    try {
      const asr = await load()
      if (msg.type === 'load') {
        post({ type: 'ready' })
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
