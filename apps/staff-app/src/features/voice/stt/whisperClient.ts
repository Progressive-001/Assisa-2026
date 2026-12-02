import { createStore } from '../modelStatus'
import type { ModelStatus } from '../types'
import { onDeviceWaitMs } from './onDevice'

// The page's side of the Whisper worker: load once, then turn recorded speech into text.
//
// The thread can hang or lose the graphics card without saying so (a loading screen that never ends, an answer that
// never comes). The page watches for that: it ends the thread, starts a new one on the processor (WebAssembly) and
// gives the waiting recordings to it, so listening is never left dead by the card. Only the card is restarted: a
// processor that is slow is still working, and ending it would throw its work away. A recording whose turn is over
// (the screen gave up on it, or it had no answer in time) is dropped, never run again for nobody.

export const whisperStatus = createStore<ModelStatus>({ state: 'idle' })

/** A recording with no answer for this long: the thread is hung (or its card was lost). */
export const TRANSCRIBE_STALL_MS = 45_000
/** A load that has not been heard from (no progress, no step) for this long is stuck. */
export const LOAD_STALL_MS = 90_000
/** `forgetLoadError` (a new customer) clears a load that has been silent this long. */
export const STUCK_FORGET_MS = 30_000

const NOT_STARTED = 'the listening model could not be loaded'

type Out =
  | { type: 'progress'; progress: number }
  | { type: 'alive' }
  | { type: 'ready'; device?: 'webgpu' | 'wasm' }
  | { type: 'text'; id: number; text: string }
  | { type: 'error'; id?: number; message: string }

type Job = {
  audio: Float32Array
  resolve: (t: string) => void
  reject: (e: Error) => void
  retried: boolean
  /** When the screen stops waiting for this recording: after that it is not run again. */
  deadline: number
  timer?: ReturnType<typeof setTimeout>
}

let worker: Worker | null = null
let nextId = 1
const waiting = new Map<number, Job>()
/** Where the model runs, once the thread has said (a card or the processor). */
let device: 'webgpu' | 'wasm' | undefined
/** The card did not work: every thread from now on uses the processor. */
let wasmOnly = false
/** Some loader asked for our own server only; a thread started again keeps it (Bank Privacy Mode). */
let ownOnlyAsked = false
/** The public demo asked for the model from Hugging Face only (never together with own-only). */
let remoteAsked = false
let lastHeard = 0
let loadWatch: ReturnType<typeof setTimeout> | undefined

const loadMessage = () => ({ type: 'load', ownOnly: ownOnlyAsked, ...(remoteAsked && !ownOnlyAsked ? { remote: true } : {}), ...(wasmOnly ? { wasmOnly: true } : {}) })

const stopLoadWatch = () => {
  clearTimeout(loadWatch)
  loadWatch = undefined
}

/** Watch a load: every sign of life from the thread starts the clock again. */
const watchLoad = () => {
  stopLoadWatch()
  lastHeard = Date.now()
  loadWatch = setTimeout(() => {
    if (whisperStatus.get().state !== 'loading') return
    // Hung on the card: the processor. Hung on the processor already: it could not be had.
    if (!wasmOnly) restart()
    else giveUp(NOT_STARTED)
  }, LOAD_STALL_MS)
}

const endThread = () => {
  stopLoadWatch()
  worker?.terminate()
  worker = null
  device = undefined
}

const settle = (id: number) => {
  const job = waiting.get(id)
  if (job) clearTimeout(job.timer)
  waiting.delete(id)
  return job
}

/** Nothing can be listened to: the thread is ended, every waiting recording is answered with the failure. */
function giveUp(message: string) {
  endThread()
  for (const id of [...waiting.keys()]) settle(id)?.reject(new Error(message))
  whisperStatus.set({ state: 'error', message })
}

/** A recording that has had no answer in time is dropped (its turn is over). If the card is the one that hung, the
 *  thread is ended and a new one on the processor takes over; a processor that is only slow is left to work. */
const stall = (id: number) => {
  settle(id)?.reject(new Error('listening did not answer'))
  if (device === 'webgpu') restart()
}

const send = (id: number, job: Job) => {
  clearTimeout(job.timer)
  job.timer = setTimeout(() => stall(id), TRANSCRIBE_STALL_MS)
  // A copy is kept: the recording is handed to the thread, and may need to be given to another.
  const audio = job.audio.slice()
  getWorker().postMessage({ type: 'transcribe', id, audio }, [audio.buffer])
}

/** End the thread, start another on the processor, and give it the recordings still waiting (each once). */
function restart() {
  endThread()
  wasmOnly = true
  whisperStatus.set({ state: 'loading', progress: 0 })
  watchLoad()
  getWorker().postMessage(loadMessage())
  for (const [id, job] of [...waiting]) {
    // Already given to a second thread, or its turn is over: it fails here, it is not run again.
    if (job.retried || Date.now() > job.deadline) settle(id)?.reject(new Error('listening did not answer'))
    else {
      job.retried = true
      send(id, job)
    }
  }
}

function getWorker() {
  if (worker) return worker
  const mine = new Worker(new URL('./whisper.worker.ts', import.meta.url), { type: 'module' })
  worker = mine
  mine.addEventListener('message', (event: MessageEvent<Out>) => {
    // A thread that was ended says nothing more.
    if (worker !== mine) return
    const msg = event.data
    lastHeard = Date.now()
    if (msg.type === 'progress') {
      whisperStatus.set({ state: 'loading', progress: msg.progress })
      watchLoad()
    } else if (msg.type === 'alive') watchLoad()
    else if (msg.type === 'ready') {
      stopLoadWatch()
      device = msg.device
      whisperStatus.set({ state: 'ready' })
    } else if (msg.type === 'text') {
      settle(msg.id)?.resolve(msg.text)
    } else if (msg.type === 'error') {
      if (msg.id === undefined) {
        stopLoadWatch()
        whisperStatus.set({ state: 'error', message: msg.message })
      } else if (device === 'webgpu' && waiting.has(msg.id)) {
        // The card failed after it had said ready (it was lost): the processor, and the recording goes again.
        restart()
      } else {
        settle(msg.id)?.reject(new Error(msg.message))
      }
    }
  })
  return mine
}

/** Start getting the listening model ready in the background (safe to call many times). Where it
 *  comes from, and how it is checked: listeningModel.ts. `own` (Bank Privacy Mode): if it couldn't
 *  be had, the status says so and stays an error for this visit, so she says it once and the
 *  customer types or taps; she isn't left asking again and again. `ownServerOnly` (the form screen
 *  in Bank Privacy Mode): every file of the model comes from this app's own server, never from
 *  Hugging Face or any other address. `remote` (the public demo, "on-device if capable"): the files come
 *  from Hugging Face only, to save the site's bandwidth. It is ignored once any loader has asked for our
 *  own server only, and it never sets that. */
export function loadWhisper(own = false, ownServerOnly = false, remote = false) {
  const s = whisperStatus.get()
  if (ownServerOnly) ownOnlyAsked = true
  if (remote && !ownOnlyAsked) remoteAsked = true
  if (s.state === 'loading' || s.state === 'ready') {
    // A load already under way (started by a loader that did not ask for our own server only) must not go on
    // to any other address from now on: the thread is told, and keeps it for good.
    if (ownServerOnly && worker) worker.postMessage({ type: 'own-only' })
    return
  }
  if (own && s.state === 'error') return
  whisperStatus.set({ state: 'loading', progress: 0 })
  watchLoad()
  getWorker().postMessage(loadMessage())
}

/** A new customer, after the model failed to load: the next `loadWhisper` may try again (once for each form).
 *  A load that has gone quiet is cleared too (most likely the graphics card: the next load uses the processor). */
export function forgetLoadError() {
  const s = whisperStatus.get()
  if (s.state === 'error') whisperStatus.set({ state: 'idle' })
  else if (s.state === 'loading' && Date.now() - lastHeard > STUCK_FORGET_MS) {
    endThread()
    wasmOnly = true
    for (const id of [...waiting.keys()]) settle(id)?.reject(new Error('listening did not start'))
    whisperStatus.set({ state: 'idle' })
  }
}

/** The demo decided this device cannot listen well enough (or never could): the thread is ended, what waits is dropped,
 *  and nothing keeps downloading or holding the graphics card. The model can be asked for again later. */
export function stopWhisper() {
  endThread()
  for (const id of [...waiting.keys()]) settle(id)?.reject(new Error('listening was stopped'))
  whisperStatus.set({ state: 'idle' })
}

export function transcribe(audio: Float32Array): Promise<string> {
  const id = nextId++
  return new Promise((resolve, reject) => {
    const job: Job = { audio, resolve, reject, retried: false, deadline: Date.now() + onDeviceWaitMs(audio.length) }
    waiting.set(id, job)
    send(id, job)
  })
}
