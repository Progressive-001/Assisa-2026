// Smaller audio for slow connections: speech squeezed to half or a quarter of the size still sounds
// clear, and squeezing it piece by piece (as it streams) gives exactly the same result as in one go.
import { describe, expect, it } from 'vitest'
import { CODECS, decodeToPcm16, decoderFor, encodeFloat, encoderFor, type Codec } from '../../src/features/voice/codecs'
import { clip } from './room'

const toPcm16 = (x: Float32Array) => {
  const v = new DataView(new ArrayBuffer(x.length * 2))
  x.forEach((s, i) => v.setInt16(i * 2, Math.round(Math.max(-1, Math.min(1, s)) * 32767), true))
  return new Uint8Array(v.buffer)
}
/** Signal-to-noise ratio in dB: how far the decoded speech is from the original. */
const snr = (a: Float32Array, b: Float32Array) => {
  let sig = 0
  let err = 0
  for (let i = 0; i < a.length; i++) {
    sig += a[i] * a[i]
    err += (a[i] - b[i]) ** 2
  }
  return 10 * Math.log10(sig / err)
}
const roundTrip = (x: Float32Array, codec: Codec) => decoderFor(codec).push(encodeFloat(x, codec)).subarray(0, x.length)

describe('audio for slow connections', () => {
  const speech = ['david-amount', 'zira-name', 'zira-assisa'].map((n) => clip(n))

  it('μ-law is half the size and sounds the same', () => {
    for (const x of speech) {
      expect(encodeFloat(x, 'mulaw').length).toBe(x.length)
      expect(snr(x, roundTrip(x, 'mulaw'))).toBeGreaterThan(35)
    }
  })

  it('ADPCM is a quarter of the size and stays clear', () => {
    for (const x of speech) {
      expect(encodeFloat(x, 'adpcm').length).toBe(Math.ceil(x.length / 2))
      expect(snr(x, roundTrip(x, 'adpcm'))).toBeGreaterThan(17)
    }
  })

  it('plain audio comes back exactly', () => {
    const x = speech[0]
    expect(snr(x, roundTrip(x, 'pcm'))).toBeGreaterThan(70) // 16-bit rounding only
  })

  for (const codec of CODECS) {
    it(`${codec}: piece by piece, in odd-sized pieces, gives exactly the same as in one go`, () => {
      const pcm = toPcm16(speech[0])
      const whole = encoderFor(codec)
      const once = Uint8Array.from([...whole.push(pcm), ...whole.flush()])
      const streamed = encoderFor(codec)
      const pieces: number[] = []
      for (let at = 0, n = 1; at < pcm.length; at += n, n = (n * 7 + 3) % 997 || 1) pieces.push(...streamed.push(pcm.subarray(at, at + n)))
      pieces.push(...streamed.flush())
      expect(Uint8Array.from(pieces)).toEqual(once)

      const dec = decoderFor(codec)
      const back: number[] = []
      for (let at = 0; at < once.length; at += 333) back.push(...dec.push(once.subarray(at, at + 333)))
      expect(Float32Array.from(back)).toEqual(decoderFor(codec).push(once))
    })
  }

  it('the server can turn an uploaded answer back into ordinary audio', () => {
    const x = speech[1]
    expect(decodeToPcm16(encodeFloat(x, 'mulaw'), 'mulaw').length).toBe(x.length * 2)
  })
})
