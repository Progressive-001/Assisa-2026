// Private listening: Whisper runs in a background thread on this laptop, so the audio never
// leaves it. With a usable graphics card it is several times faster; otherwise it runs on the
// processor. The English "base" model downloads once and is then cached.
//
// Where the model comes from:
//  · chosen by staff on a laptop ("Private listening"): downloaded once from Hugging Face, and the
//    WebAssembly it runs on from a public CDN, as before;
//  · in Bank Privacy Mode (`own`): only from this app's own server, under /models/. Nothing is asked
//    of any other server. The files are put there once by the owner (`npm run listen:model`; see the
//    README, "Bank Privacy Mode"). Until they are, this says so and listening stays off: the
//    customer types or taps.
import { env, pipeline } from '@huggingface/transformers'
import { probeGpu } from '../gpu'

const MODEL = 'Xenova/whisper-base.en'
/** Where our own server keeps the model, and the WebAssembly it runs on (public/models). */
const OWN = '/models/'
const OWN_MODEL = `${OWN}${MODEL}/`
const OWN_RUNTIME = `${OWN}ort/`
/** What the page is told when the files aren't on our own server yet. */
const NOT_INSTALLED = 'the listening model is not on this server yet'

type Device = 'webgpu' | 'wasm'
type In = { type: 'load'; own?: boolean } | { type: 'transcribe'; id: number; audio: Float32Array }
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

/** Is this file really on our own server? A missing file can come back as the app's own page. */
async function onOurServer(path: string, json = false): Promise<boolean> {
  try {
    const res = await fetch(path, { method: json ? 'GET' : 'HEAD', cache: 'no-store' })
    if (!res.ok || (res.headers.get('Content-Type') ?? '').includes('text/html')) return false
    if (json) JSON.parse(await res.text())
    return true
  } catch {
    return false
  }
}

/** Point the runtime at our own server only, and say which form of the model is there: the small
 *  one (always needed), and the larger one a graphics card uses (optional). Checked before anything
 *  is loaded, so a missing file is never kept in the browser's cache as if it were the model. */
async function fromOwnServer(): Promise<{ gpu: boolean }> {
  const [config, encoder, decoder, runtime] = await Promise.all([
    onOurServer(`${OWN_MODEL}config.json`, true),
    onOurServer(`${OWN_MODEL}onnx/encoder_model_quantized.onnx`),
    onOurServer(`${OWN_MODEL}onnx/decoder_model_merged_quantized.onnx`),
    onOurServer(`${OWN_RUNTIME}ort-wasm-simd-threaded.jsep.wasm`),
  ])
  if (!config || !encoder || !decoder || !runtime) throw new Error(NOT_INSTALLED)
  env.allowRemoteModels = false
  env.allowLocalModels = true
  env.localModelPath = OWN
  const onnx = env.backends.onnx as { wasm?: { wasmPaths?: string } }
  if (onnx.wasm) onnx.wasm.wasmPaths = OWN_RUNTIME
  const [bigEncoder, bigDecoder] = await Promise.all([onOurServer(`${OWN_MODEL}onnx/encoder_model.onnx`), onOurServer(`${OWN_MODEL}onnx/decoder_model_merged.onnx`)])
  return { gpu: bigEncoder && bigDecoder }
}

function load(own = false) {
  model ??= (async () => {
    const ours = own ? await fromOwnServer() : undefined
    const device: Device = (!ours || ours.gpu) && (await probeGpu()) ? 'webgpu' : 'wasm'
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
      const asr = await load(msg.type === 'load' && msg.own)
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
