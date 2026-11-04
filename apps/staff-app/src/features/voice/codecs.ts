// Smaller audio for slow connections. Assisa's voice is 24,000 samples a second: 384 kbit/s as plain
// 16-bit audio ('pcm'), which a busy mobile network often can't keep up with, so the voice stops and
// starts. Two smaller forms:
// - 'mulaw' (G.711 μ-law): half the size (192 kbit/s), and sounds the same (about 38 dB signal to
//   noise on speech). Also used for the customer's answers on the way up when the line is slow.
// - 'adpcm' (IMA ADPCM): a quarter of the size (96 kbit/s), clear, with a slight hiss (about 18–25
//   dB). Only for very slow lines, where a steady voice matters more than the last bit of polish.
//
// All of it works piece by piece, so audio is squeezed and played as it streams. Used by the server
// (server/voiceProxy.ts) and the browser (tts/cloudTts.ts, stt/cloudStt.ts); no other code needed.

export type Codec = 'pcm' | 'mulaw' | 'adpcm'
export const CODECS: readonly Codec[] = ['pcm', 'mulaw', 'adpcm']

const STEPS = [
  7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107, 118, 130, 143, 157, 173, 190, 209, 230, 253,
  279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796, 876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327, 3660, 4026,
  4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767,
]
const INDEX_MOVE = [-1, -1, -1, -1, 2, 4, 6, 8, -1, -1, -1, -1, 2, 4, 6, 8]

const clamp16 = (v: number) => (v > 32767 ? 32767 : v < -32768 ? -32768 : v)
const clampIndex = (i: number) => (i < 0 ? 0 : i > 88 ? 88 : i)

/** Shared by the encoder and decoder: each side keeps the same running guess of the next sample. */
class State {
  predicted = 0
  index = 0

  /** Rebuild a sample from its 4-bit code (the decoder; the encoder does the same to stay in step). */
  apply(code: number): number {
    const step = STEPS[this.index]
    let diff = step >> 3
    if (code & 4) diff += step
    if (code & 2) diff += step >> 1
    if (code & 1) diff += step >> 2
    this.predicted = clamp16(code & 8 ? this.predicted - diff : this.predicted + diff)
    this.index = clampIndex(this.index + INDEX_MOVE[code])
    return this.predicted
  }
}

/** 16-bit little-endian audio in, ADPCM out (two samples a byte, the first in the low half). */
export class AdpcmEncoder {
  private state = new State()
  private carry: number | null = null // half a sample (one byte) left over between pieces
  private waiting: number | null = null // one sample's code, waiting for its pair to fill a byte

  private code(sample: number): number {
    const step = STEPS[this.state.index]
    let diff = sample - this.state.predicted
    let code = 0
    if (diff < 0) {
      code = 8
      diff = -diff
    }
    if (diff >= step) {
      code |= 4
      diff -= step
    }
    if (diff >= step >> 1) {
      code |= 2
      diff -= step >> 1
    }
    if (diff >= step >> 2) code |= 1
    this.state.apply(code)
    return code
  }

  /** Squeeze the next piece of 16-bit audio (any length, even an odd number of bytes). */
  push(bytes: Uint8Array): Uint8Array {
    let all = bytes
    if (this.carry !== null) {
      all = new Uint8Array(bytes.length + 1)
      all[0] = this.carry
      all.set(bytes, 1)
      this.carry = null
    }
    const samples = all.length >> 1
    if (all.length & 1) this.carry = all[all.length - 1]
    const view = new DataView(all.buffer, all.byteOffset, samples * 2)
    const codes: number[] = []
    if (this.waiting !== null) codes.push(this.waiting)
    this.waiting = null
    for (let i = 0; i < samples; i++) codes.push(this.code(view.getInt16(i * 2, true)))
    // An odd sample out waits for the next piece, so every byte holds two samples.
    if (codes.length & 1) this.waiting = codes.pop()!
    const out = new Uint8Array(codes.length >> 1)
    for (let i = 0; i < codes.length; i += 2) out[i >> 1] = codes[i] | (codes[i + 1] << 4)
    return out
  }

  /** The end of the audio: a last odd sample is paired with silence. */
  flush(): Uint8Array {
    const out = this.waiting === null ? new Uint8Array(0) : Uint8Array.of(this.waiting)
    this.waiting = null
    this.carry = null
    return out
  }
}

/** ADPCM in, float samples (−1…1) out, piece by piece. */
export class AdpcmDecoder {
  private state = new State()

  push(bytes: Uint8Array): Float32Array {
    const out = new Float32Array(bytes.length * 2)
    for (let i = 0; i < bytes.length; i++) {
      out[i * 2] = this.state.apply(bytes[i] & 15) / 32768
      out[i * 2 + 1] = this.state.apply(bytes[i] >> 4) / 32768
    }
    return out
  }
}

// ── μ-law ──

const BIAS = 0x84
const CLIP = 32635

function toMulaw(sample: number): number {
  let s = sample
  const sign = s < 0 ? 0x80 : 0
  if (sign) s = -s
  if (s > CLIP) s = CLIP
  s += BIAS
  let exp = 7
  for (let mask = 0x4000; (s & mask) === 0 && exp > 0; exp--, mask >>= 1);
  const mantissa = (s >> (exp + 3)) & 0x0f
  return ~(sign | (exp << 4) | mantissa) & 0xff
}

function fromMulaw(byte: number): number {
  const u = ~byte & 0xff
  const exp = (u >> 4) & 7
  const s = ((((u & 0x0f) << 3) + BIAS) << exp) - BIAS
  return u & 0x80 ? -s : s
}

// ── One interface for all three ──

/** Squeezes 16-bit little-endian audio, piece by piece. */
export type Encoder = { push(bytes: Uint8Array): Uint8Array; flush(): Uint8Array }
/** Turns squeezed audio back into float samples (−1…1), piece by piece. */
export type Decoder = { push(bytes: Uint8Array): Float32Array }

/** Keeps an odd byte between pieces, so 16-bit samples are never split. */
function pairs(each: (view: DataView, samples: number) => Uint8Array): Encoder {
  let carry: number | null = null
  return {
    push(bytes) {
      let all = bytes
      if (carry !== null) {
        all = new Uint8Array(bytes.length + 1)
        all[0] = carry
        all.set(bytes, 1)
        carry = null
      }
      if (all.length & 1) carry = all[all.length - 1]
      const samples = all.length >> 1
      return each(new DataView(all.buffer, all.byteOffset, samples * 2), samples)
    },
    flush: () => new Uint8Array(0),
  }
}

export function encoderFor(codec: Codec): Encoder {
  if (codec === 'adpcm') return new AdpcmEncoder()
  if (codec === 'mulaw') {
    return pairs((view, samples) => {
      const out = new Uint8Array(samples)
      for (let i = 0; i < samples; i++) out[i] = toMulaw(view.getInt16(i * 2, true))
      return out
    })
  }
  return pairs((view, samples) => new Uint8Array(view.buffer, view.byteOffset, samples * 2).slice())
}

export function decoderFor(codec: Codec): Decoder {
  if (codec === 'adpcm') return new AdpcmDecoder()
  if (codec === 'mulaw') {
    return {
      push(bytes) {
        const out = new Float32Array(bytes.length)
        for (let i = 0; i < bytes.length; i++) out[i] = fromMulaw(bytes[i]) / 32768
        return out
      },
    }
  }
  const even = pairs((view, samples) => {
    const out = new Float32Array(samples)
    for (let i = 0; i < samples; i++) out[i] = view.getInt16(i * 2, true) / 32768
    return new Uint8Array(out.buffer)
  })
  return { push: (bytes) => new Float32Array(even.push(bytes).buffer) }
}

/** Float samples (−1…1) → squeezed audio, in one go (the customer's recorded answer). */
export function encodeFloat(samples: Float32Array, codec: Codec = 'adpcm'): Uint8Array {
  const pcm = new DataView(new ArrayBuffer(samples.length * 2))
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]))
    pcm.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true)
  }
  const enc = encoderFor(codec)
  const body = enc.push(new Uint8Array(pcm.buffer))
  const tail = enc.flush()
  const out = new Uint8Array(body.length + tail.length)
  out.set(body)
  out.set(tail, body.length)
  return out
}

/** Squeezed audio → 16-bit little-endian audio, in one go (the server, before passing an answer on). */
export function decodeToPcm16(bytes: Uint8Array, codec: Codec = 'adpcm'): Uint8Array {
  const samples = decoderFor(codec).push(bytes)
  const out = new DataView(new ArrayBuffer(samples.length * 2))
  for (let i = 0; i < samples.length; i++) out.setInt16(i * 2, Math.max(-32768, Math.min(32767, Math.round(samples[i] * 32768))), true)
  return new Uint8Array(out.buffer)
}
