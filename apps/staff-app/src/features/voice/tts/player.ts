// Plays generated audio chunks back to back, without gaps, and can stop at once.

let ctx: AudioContext | null = null
let sources: AudioBufferSourceNode[] = []
let endsAt = 0

function context() {
  ctx ??= new AudioContext()
  if (ctx.state === 'suspended') void ctx.resume()
  return ctx
}

/** Queue a chunk; resolves when it has finished playing (or was stopped). */
/** `gap`: silence before this chunk, in seconds. A breath between sentences; 0 to continue a stream. */
export function playChunk(samples: Float32Array, rate: number, gap = 0.12): Promise<void> {
  const ac = context()
  const buffer = ac.createBuffer(1, samples.length, rate)
  buffer.copyToChannel(samples as Float32Array<ArrayBuffer>, 0)
  const source = ac.createBufferSource()
  source.buffer = buffer
  source.connect(ac.destination)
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
