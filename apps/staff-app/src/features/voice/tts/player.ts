// Plays generated audio chunks back to back, without gaps, and can stop at once.

let ctx: AudioContext | null = null
let sources: AudioBufferSourceNode[] = []
let endsAt = 0
// Measures how loud Assisa is as she plays, for the live circle (speakingLevel). It only listens in.
let meter: AnalyserNode | null = null
let wave: Float32Array<ArrayBuffer> | null = null

function context() {
  ctx ??= new AudioContext()
  if (ctx.state === 'suspended') void ctx.resume()
  if (!meter) {
    meter = ctx.createAnalyser()
    meter.fftSize = 512
    meter.connect(ctx.destination)
    wave = new Float32Array(meter.fftSize)
  }
  return ctx
}

/** May this page make sound yet? A browser holds a page's sound until the visitor first taps or
 *  presses a key on it (unless they came from another page of the same site, or use it often). */
export async function soundAllowed(): Promise<boolean> {
  if (typeof AudioContext === 'undefined') return false
  const ac = context()
  const running = () => (ac.state as AudioContextState) === 'running'
  if (running()) return true
  await Promise.race([ac.resume().catch(() => {}), new Promise((r) => setTimeout(r, 400))])
  return running()
}

// A voice played outside this page (the browser's own speech) says how loud it is here.
let outside: () => number = () => 0
export function setOutsideLevel(level: () => number) {
  outside = level
}

/** How loud Assisa's voice is right now: 0 (silent) to 1. */
export function speakingLevel(): number {
  if (!meter || !wave || !sources.length) return outside()
  meter.getFloatTimeDomainData(wave)
  let sum = 0
  for (let i = 0; i < wave.length; i++) sum += wave[i] * wave[i]
  return Math.min(1, Math.sqrt(sum / wave.length) * 5)
}

/** Queue a chunk; resolves when it has finished playing (or was stopped). */
/** `gap`: silence before this chunk, in seconds. A breath between sentences; 0 to continue a stream. */
export function playChunk(samples: Float32Array, rate: number, gap = 0.12): Promise<void> {
  const ac = context()
  const buffer = ac.createBuffer(1, samples.length, rate)
  buffer.copyToChannel(samples as Float32Array<ArrayBuffer>, 0)
  const source = ac.createBufferSource()
  source.buffer = buffer
  // Through the meter to the speakers (the meter passes the sound on unchanged).
  source.connect(meter ?? ac.destination)
  const start = Math.max(ac.currentTime + 0.02, endsAt + gap)
  source.start(start)
  endsAt = start + buffer.duration
  sources.push(source)
  return new Promise((resolve) => {
    source.onended = () => {
      sources = sources.filter((s) => s !== source)
      resolve()
    }
  })
}

/** Seconds of voice queued that haven't played yet (0 when it has run dry). */
export function queuedSeconds() {
  return ctx ? Math.max(0, endsAt - ctx.currentTime) : 0
}

export function stopPlayback() {
  sources.forEach((s) => {
    s.onended = null
    try {
      s.stop()
    } catch {
      // already stopped
    }
  })
  sources = []
  endsAt = 0
}
