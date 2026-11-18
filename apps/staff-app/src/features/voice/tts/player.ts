// Plays generated audio chunks back to back, without gaps. It can stop at once, and it can pause and
// carry on from the very same spot (a noise in the room, while it is not yet known whether the
// customer spoke: she holds her breath, then continues the sentence, never starts it again).
//
// There is one speaker for the whole page, and more than one part of the app talks through it (the
// conversation, and the kiosk's screens read aloud). Each has its own name here (an owner), so one
// never cuts the other off: stopping stops only your own sound, and a voice that wants to start
// while another is still talking waits for it to finish (voiceBusy).

import { setSoundUse } from '../audioSession'

let ctx: AudioContext | null = null
type Playing = { node: AudioBufferSourceNode; owner: number; ended: () => void }
let sources: Playing[] = []
let endsAt = 0
/** Paused on purpose (pausePlayback), as opposed to held by the browser. */
let held = false
// Measures how loud Assisa is as she plays, for the live circle (speakingLevel). It only listens in.
let meter: AnalyserNode | null = null
let wave: Float32Array<ArrayBuffer> | null = null

let owners = 0
/** A name for one part of the app that speaks. */
export const newSpeaker = () => ++owners

const running = (ac: AudioContext) => (ac.state as AudioContextState) === 'running'

function context() {
  if (!ctx) {
    ctx = new AudioContext()
    // On an iPhone or iPad, her voice plays even with the silent switch on (audioSession.ts).
    setSoundUse('speaking')
    // The browser or the device paused the sound itself (a call, another app, a long idle; Safari
    // calls it "interrupted"): start it again as soon as it lets us, and at the next tap or key if it
    // wants one. Safari on an iPhone lets sound start on the END of a tap (touchend, click), not on
    // the finger going down, so all of them are listened to.
    ctx.onstatechange = () => wakeSound()
    if (typeof window !== 'undefined') {
      for (const event of ['pointerdown', 'touchend', 'click']) window.addEventListener(event, wakeSound, { capture: true, passive: true })
      window.addEventListener('keydown', wakeSound, { capture: true })
      // Back from another app or tab: Safari leaves the sound suspended until it is asked again.
      if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && wakeSound())
    }
  }
  wakeSound()
  if (!meter) {
    meter = ctx.createAnalyser()
    meter.fftSize = 512
    meter.connect(ctx.destination)
    wave = new Float32Array(meter.fftSize)
  }
  return ctx
}

/** Not paused on purpose, yet not running: ask the browser to let the sound go on. */
function wakeSound() {
  if (ctx && !held && !running(ctx)) void ctx.resume().catch(() => {})
}

/** May this page make sound yet? A browser holds a page's sound until the visitor first taps or
 *  presses a key on it (unless they came from another page of the same site, or use it often). */
export async function soundAllowed(): Promise<boolean> {
  if (typeof AudioContext === 'undefined') return false
  const ac = context()
  if (running(ac)) return true
  await Promise.race([ac.resume().catch(() => {}), new Promise((r) => setTimeout(r, 400))])
  return running(ac)
}

/**
 * Wait until sound can really come out of the speaker, so a line is never counted as said while the
 * browser is holding it back. True at once when it is running (or paused on purpose: it will carry
 * on). Otherwise it waits, up to `waitMs`, for the browser to allow it (the customer's next tap or key
 * does). False: still held, or `isCurrent` says this line is no longer wanted.
 */
export async function soundRunning(isCurrent: () => boolean, waitMs: number): Promise<boolean> {
  if (typeof AudioContext === 'undefined') return false
  const ac = context()
  const until = performance.now() + waitMs
  while (!running(ac) && !held) {
    if (!isCurrent() || performance.now() > until) return false
    wakeSound()
    await new Promise((r) => setTimeout(r, 200))
  }
  return true
}

// A voice played outside this page (the browser's own speech) says how loud it is here.
let outside: () => number = () => 0
export function setOutsideLevel(level: () => number) {
  outside = level
}

/** How loud Assisa's voice is right now: 0 (silent) to 1. */
export function speakingLevel(): number {
  if (!meter || !wave || !sources.length || held) return held ? 0 : outside()
  meter.getFloatTimeDomainData(wave)
  let sum = 0
  for (let i = 0; i < wave.length; i++) sum += wave[i] * wave[i]
  return Math.min(1, Math.sqrt(sum / wave.length) * 5)
}

/** Queue a chunk; resolves when it has finished playing (or was stopped).
 *  `gap`: silence before this chunk, in seconds. A breath between sentences; 0 to continue a stream.
 *  `owner`: who is speaking (newSpeaker), so only they can stop it. */
export function playChunk(samples: Float32Array, rate: number, gap = 0.12, owner = 0): Promise<void> {
  const ac = context()
  const buffer = ac.createBuffer(1, samples.length, rate)
  buffer.copyToChannel(samples as Float32Array<ArrayBuffer>, 0)
  const node = ac.createBufferSource()
  node.buffer = buffer
  // Through the meter to the speakers (the meter passes the sound on unchanged).
  node.connect(meter ?? ac.destination)
  const start = Math.max(ac.currentTime + 0.02, endsAt + gap)
  node.start(start)
  endsAt = start + buffer.duration
  return new Promise((resolve) => {
    const playing: Playing = {
      node,
      owner,
      ended: () => {
        sources = sources.filter((s) => s !== playing)
        resolve()
      },
    }
    node.onended = playing.ended
    sources.push(playing)
  })
}

/** Seconds of voice queued that haven't played yet (0 when it has run dry). */
export function queuedSeconds() {
  return ctx ? Math.max(0, endsAt - ctx.currentTime) : 0
}

/** Someone else's voice is still coming out of the speaker (not `owner`'s own). */
export function voiceBusy(owner: number) {
  return sources.some((s) => s.owner !== owner)
}

/** Stop the sound at once. With an `owner`: only their own (another voice carries on). Whoever was
 *  waiting for a stopped chunk to end is told now, so nothing is left waiting for ever. */
export function stopPlayback(owner?: number) {
  const mine = (s: Playing) => owner === undefined || s.owner === owner
  const stopped = sources.filter(mine)
  sources = sources.filter((s) => !mine(s))
  for (const s of stopped) {
    s.node.onended = null
    try {
      s.node.stop()
    } catch {
      // already stopped
    }
    s.ended()
  }
  if (sources.length) return
  endsAt = 0
  // Nothing left to pause: the next voice starts straight away.
  if (held) resumePlayback()
}

/** Hold the sound exactly where it is (nothing is lost). */
export function pausePlayback() {
  if (!ctx || held || !sources.length) return
  held = true
  void ctx.suspend().catch(() => {})
}

/** Carry on from the very same spot. */
export function resumePlayback() {
  if (!held) return
  held = false
  void ctx?.resume().catch(() => {})
}

/** Paused on purpose just now. */
export const playbackPaused = () => held
