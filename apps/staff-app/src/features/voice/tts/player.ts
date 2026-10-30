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
export function playChunk(samples: Float32Array, rate: number): Promise<void> {
  const ac = context()
  const buffer = ac.createBuffer(1, samples.length, rate)
  buffer.copyToChannel(samples as Float32Array<ArrayBuffer>, 0)
  const source = ac.createBufferSource()
  source.buffer = buffer
  source.connect(ac.destination)
  // A short breath between sentences sounds more natural than none.
  const start = Math.max(ac.currentTime + 0.02, endsAt + 0.12)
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
