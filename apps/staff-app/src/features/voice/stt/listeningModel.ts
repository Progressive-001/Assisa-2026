// Where the on-device listening model comes from, and how it is checked before it is used.
//
// Every deployment can listen on the device with no step by hand:
//   1. this app's own server first (/models/, put there by `npm run listen:model`: optional);
//   2. otherwise Hugging Face, the model's public home, once: the same files the script fetches;
//   3. then the copy kept on this tablet (the browser's cache), so it is never fetched again.
// Each file is pinned (listening-model.json): its size and SHA-256 are written down, and a file that
// doesn't match them, from wherever it came, is not used. So the files can't change under us.
//
// This is a download of the MODEL only: it is a request for a published file, with nothing in it
// about any customer. No audio and no words leave the tablet. Only Hugging Face is added to what the
// listening thread may reach (scripts/vercel-output.mjs).
//
// If none of it can be had (offline on the first visit, a changed file), listening stays off, as
// before: she says so once and the customer types or taps. Never listening in the cloud instead.

import PINS from './listening-model.json'

export type PinnedFile = { path: string; size: number; sha256: string }

export const MODEL: string = PINS.model
/** The model's revision on Hugging Face. The content is pinned whatever it says (sha256 below). */
export const REVISION: string = PINS.revision
export const PINNED: readonly PinnedFile[] = PINS.files
/** How the model is run, in the browser (whisper.worker.ts) and by the measuring script
 *  (scripts/measure-listening.mjs): one list, so what is measured is what the tablet does. */
export const RUN = PINS.run
/** Our own server's copy (public/models), and the WebAssembly the model runs on (always shipped:
 *  the build copies it from node_modules, see vite.config.ts). */
export const OWN = '/models/'
export const OWN_MODEL = `${OWN}${MODEL}/`
export const OWN_RUNTIME = `${OWN}ort/`
/** The one outside origin the listening thread may reach, for the model's files only. */
export const MODEL_ORIGIN = 'https://huggingface.co'
export const HF_MODEL = `${MODEL_ORIGIN}/${MODEL}/resolve/${encodeURIComponent(REVISION)}/`

/**
 * "Our own server only", as one latch: once any loader in Bank Privacy Mode has asked for it, it stays on for the
 * life of the listening thread, whatever started the load first. (A load that began without it, by a loader that
 * did not yet know the mode, must not be allowed to go on to Hugging Face once Bank Privacy Mode is known.)
 */
export function ownOnlyLatch() {
  let on = false
  return {
    /** A loader asks. `true` turns it on for good; anything else changes nothing. Returns where it stands. */
    ask(wanted?: boolean) {
      if (wanted) on = true
      return on
    },
    get on() {
      return on
    },
  }
}

export type Device = 'webgpu' | 'wasm'
export type Backend = { device: Device; dtype: 'fp32' | 'q8' }

/**
 * Where the model runs, in the order to try. With a graphics card that really answers (WebGPU): the card, then, if it
 * cannot run the model, the processor (WebAssembly). With no usable card: the processor only. Both use the pinned,
 * checked files and the one form that was measured (`RUN.dtype`): the larger form is not pinned, so it is never used.
 */
export function backendsFor(gpuUsable: boolean): Backend[] {
  const run: Backend['dtype'] = RUN.dtype as Backend['dtype']
  const cpu: Backend = { device: 'wasm', dtype: run }
  return gpuUsable ? [{ device: 'webgpu', dtype: run }, cpu] : [cpu]
}

/** What the page is told when the model can't be had from anywhere. */
export const NOT_AVAILABLE = 'the listening model could not be loaded'

/** Where one pinned file is looked for, in order: our own server, then Hugging Face. `ownOnly`
 *  (the form screen in Bank Privacy Mode): our own server and nothing else, never a CDN. `remote` (the public
 *  demo, "on-device if capable"): Hugging Face only, so the site's own bandwidth is not spent on the model.
 *  `ownOnly` always wins over `remote`. */
export const sourcesFor = (path: string, ownOnly = false, remote = false) =>
  ownOnly ? [`${OWN_MODEL}${path}`] : remote ? [`${HF_MODEL}${path}`] : [`${OWN_MODEL}${path}`, `${HF_MODEL}${path}`]

export const pinFor = (path: string) => PINNED.find((p) => p.path === path)

/** The pinned file a request from the model library is for (it asks by a path or a full URL), if any. */
export function pinnedFileOf(request: string): PinnedFile | undefined {
  const at = request.indexOf(`${MODEL}/`)
  if (at < 0) return undefined
  let rest = request.slice(at + MODEL.length + 1)
  // A Hugging Face address has "resolve/<revision>/" before the file.
  rest = rest.replace(/^resolve\/[^/]+\//, '')
  return pinFor(rest.split(/[?#]/)[0])
}

export type Deps = {
  fetch: (url: string) => Promise<Response>
  sha256: (bytes: Uint8Array) => Promise<string>
  /** The copy on this tablet (the browser's cache); undefined where there is none. */
  cache?: { match: (key: string) => Promise<Response | undefined>; put: (key: string, res: Response) => Promise<void> }
  /** Only our own server may be asked for a file: never Hugging Face or any other address. Read at each attempt, so
   *  it may be a getter that turns on while a file is in flight. */
  ownOnly?: boolean
  /** The public demo: the model's files come from Hugging Face only, not from this app's own server. Never
   *  overrides `ownOnly`: once that is on, Hugging Face is not asked. */
  remote?: boolean
  /** Bytes received so far of one file (for the "getting ready" progress). */
  onBytes?: (path: string, loaded: number, total: number) => void
}

export const hex = (buffer: ArrayBuffer) => [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, '0')).join('')

/** The browser's own SHA-256. */
export const webSha256 = async (bytes: Uint8Array) => hex(await crypto.subtle.digest('SHA-256', bytes as Uint8Array<ArrayBuffer>))

/** Is this response really the file, and not the app's own page (a missing file can come back as it)? */
const looksLikeFile = (res: Response) => res.ok && !(res.headers.get('Content-Type') ?? '').includes('text/html')

async function bytesOf(res: Response, pin: PinnedFile, onBytes?: Deps['onBytes']): Promise<Uint8Array> {
  if (!res.body || !onBytes) return new Uint8Array(await res.arrayBuffer())
  const reader = res.body.getReader()
  const out = new Uint8Array(pin.size)
  let loaded = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    // More than it should be: not the pinned file.
    if (loaded + value.length > pin.size) {
      await reader.cancel()
      return new Uint8Array(0)
    }
    out.set(value, loaded)
    loaded += value.length
    onBytes(pin.path, loaded, pin.size)
  }
  return loaded === pin.size ? out : out.slice(0, loaded)
}

const matches = async (bytes: Uint8Array, pin: PinnedFile, deps: Deps) => bytes.length === pin.size && (await deps.sha256(bytes)) === pin.sha256

/** The key the tablet's copy is kept under (never fetched: only a name). */
export const cacheKeyFor = (pin: PinnedFile) => `${HF_MODEL}${pin.path}#${pin.sha256.slice(0, 16)}`

/**
 * One pinned file, checked: from the tablet's copy, else our own server, else Hugging Face. Throws
 * when none of them has the right file (listening then stays off).
 */
export async function pinnedFile(pin: PinnedFile, deps: Deps): Promise<Uint8Array> {
  const key = cacheKeyFor(pin)
  try {
    const kept = await deps.cache?.match(key)
    if (kept) {
      const bytes = new Uint8Array(await kept.arrayBuffer())
      if (await matches(bytes, pin, deps)) return bytes
    }
  } catch {
    // No copy on this tablet: fetched below.
  }
  // Every address in turn, and our own server only is read again at each attempt: a file that began from our own
  // server must not go on to Hugging Face once a loader in Bank Privacy Mode has turned it on (`ownOnly` is live).
  for (const url of sourcesFor(pin.path, false, deps.remote)) {
    if (deps.ownOnly && url !== sourcesFor(pin.path, true)[0]) continue
    let res: Response
    try {
      res = await deps.fetch(url)
    } catch {
      continue
    }
    if (!looksLikeFile(res)) continue
    const bytes = await bytesOf(res, pin, deps.onBytes).catch(() => new Uint8Array(0))
    if (!(await matches(bytes, pin, deps))) continue
    try {
      await deps.cache?.put(key, new Response(bytes as Uint8Array<ArrayBuffer>))
    } catch {
      // Not kept (no room, a private window): fetched again next visit.
    }
    return bytes
  }
  throw new Error(NOT_AVAILABLE)
}

/**
 * What the model library reads its files through (its "custom cache"): the pinned files, checked.
 * `preload` gets every one first, so a missing or changed file stops loading cleanly, before the
 * model starts. A file the library asks for that isn't pinned (the larger form a graphics card uses)
 * is left to the library, which reads it from our own server only (it may fetch from nowhere else).
 */
export function pinnedReader(deps: Deps) {
  const loading = new Map<string, Promise<Uint8Array>>()
  const get = (pin: PinnedFile) => {
    let bytes = loading.get(pin.path)
    if (!bytes) loading.set(pin.path, (bytes = pinnedFile(pin, deps)))
    return bytes
  }
  return {
    async preload() {
      try {
        await Promise.all(PINNED.map(get))
      } catch (e) {
        loading.clear()
        throw e
      }
    },
    async match(request: string | { url: string }) {
      const pin = pinnedFileOf(typeof request === 'string' ? request : request.url)
      if (!pin) return undefined
      return new Response((await get(pin)) as Uint8Array<ArrayBuffer>)
    },
    /** The library offers what it read: already kept (only checked files are). */
    async put() {},
    /** The model is running: its files needn't be held twice. */
    release() {
      loading.clear()
    },
  }
}
