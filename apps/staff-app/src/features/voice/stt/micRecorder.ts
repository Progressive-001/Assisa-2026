// Records one spoken answer from the microphone and stops by itself when the customer pauses.
// Audio stays in memory on this laptop (16 kHz mono, as Whisper expects) and is never stored.

export type Recording = {
  /** Resolves with the recorded speech, or null if nobody spoke. */
  done: Promise<Float32Array | null>
  /** Finish now (the "stop" button). */
  stop: () => void
}

type Options = {
  onSpeechStart?: () => void
  silenceMs?: number
  maxMs?: number
  /** Give up if nobody starts speaking within this time. */
  waitMs?: number
}

export const canRecord = typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia

export function recordAnswer({ onSpeechStart, silenceMs = 1100, maxMs = 20000, waitMs = 9000 }: Options = {}): Recording {
  let finish: () => void = () => {}
  const done = new Promise<Float32Array | null>((resolve, reject) => {
    navigator.mediaDevices
      .getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
      .then((stream) => {
        const ctx = new AudioContext({ sampleRate: 16000 })
        const source = ctx.createMediaStreamSource(stream)
        // ScriptProcessor is old but simple and works everywhere; it only reads the samples.
        const node = ctx.createScriptProcessor(2048, 1, 1)
        const chunks: Float32Array[] = []
        const preRoll: Float32Array[] = [] // keep ~0.4 s before speech starts, so first syllables aren't cut
        const started = performance.now()
        let speaking = false
        let lastVoice = 0
        let noiseFloor = 0.008
        let frames = 0
        let closed = false

        const close = (result: Float32Array | null) => {
          if (closed) return
          closed = true
          node.disconnect()
          source.disconnect()
          stream.getTracks().forEach((t) => t.stop())
          void ctx.close()
          resolve(result)
        }
        finish = () => close(speaking ? join(chunks) : null)

        node.onaudioprocess = (e) => {
          const data = new Float32Array(e.inputBuffer.getChannelData(0))
          let sum = 0
          for (let i = 0; i < data.length; i++) sum += data[i] * data[i]
          const rms = Math.sqrt(sum / data.length)
          const now = performance.now()
          frames++
          // Learn the room's background level during the first moments, then speech is anything well above it.
          if (!speaking && frames < 6) noiseFloor = Math.max(noiseFloor, rms)
          const threshold = Math.max(0.015, noiseFloor * 2.5)

          if (rms > threshold) {
            if (!speaking) {
              speaking = true
              chunks.push(...preRoll)
              onSpeechStart?.()
            }
            lastVoice = now
          }
          if (speaking) chunks.push(data)
          else {
            preRoll.push(data)
            if (preRoll.length > 3) preRoll.shift()
          }

          if (speaking && now - lastVoice > silenceMs) close(join(chunks))
          else if (speaking && now - started > maxMs) close(join(chunks))
          else if (!speaking && now - started > waitMs) close(null)
        }
        source.connect(node)
        node.connect(ctx.destination) // required for processing to run; it outputs silence
      })
      .catch(reject)
  })
  return { done, stop: () => finish() }
}

function join(chunks: Float32Array[]) {
  const out = new Float32Array(chunks.reduce((n, c) => n + c.length, 0))
  let offset = 0
  for (const c of chunks) {
    out.set(c, offset)
    offset += c.length
  }
  return out
}
