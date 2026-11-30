// "Read it to me", played: the joined reading goes out as ONE sound through the page's one speaker
// (the tablet's own output, the headset when one is in), so there is no gap or click between pieces;
// stopping it (a second tap, or the customer speaking: both stop her own voice) stops it at once,
// and nothing is fetched while it plays. The browser's sound is a stand-in; no sound is made.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { joinSound, PIECE_RATE } from '../../src/features/voice/readAloud/clips'
import { detailReading } from '../../src/features/voice/readAloud/join'
import { PIECE_KEYS, type PieceKey } from '../../src/features/voice/readAloud/pieces'

class FakeContext {
  static made: FakeContext[] = []
  state = 'running'
  currentTime = 0
  destination = {}
  onstatechange: (() => void) | null = null
  nodes: FakeNode[] = []
  constructor() {
    FakeContext.made.push(this)
  }
  createAnalyser() {
    return { fftSize: 0, connect() {}, getFloatTimeDomainData() {} }
  }
  createBuffer(_channels: number, length: number, rate: number) {
    return { duration: length / rate, length, copyToChannel() {} }
  }
  createBufferSource() {
    const node = new FakeNode()
    this.nodes.push(node)
    return node
  }
  async suspend() {}
  async resume() {}
}
class FakeNode {
  buffer: { duration: number; length: number } | null = null
  onended: (() => void) | null = null
  stopped = false
  connect() {}
  start() {}
  stop() {
    this.stopped = true
  }
}

const settled = async (p: Promise<unknown>) => {
  let done = false
  void p.then(() => (done = true))
  await Promise.resolve()
  await Promise.resolve()
  return done
}

beforeEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
  FakeContext.made = []
  vi.stubGlobal('AudioContext', FakeContext)
  vi.stubGlobal('window', { addEventListener() {} })
})

describe('a reading, played', () => {
  it('is one sound, gapless, with nothing fetched; stopping her own voice stops it, and only hers', async () => {
    const fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)
    const player = await import('../../src/features/voice/tts/player')
    const clip = new Float32Array(PIECE_RATE / 4).fill(0.3)
    const sounds = new Map<PieceKey, Float32Array>(PIECE_KEYS.map((k) => [k, clip]))
    const { sound } = joinSound(detailReading({ kind: 'phone', value: '09020445004' }).steps, sounds)
    const her = player.newSpeaker()
    const other = player.newSpeaker()
    const reading = player.playChunk(sound!, PIECE_RATE, 0, her)
    const screen = player.playChunk(new Float32Array(PIECE_RATE), PIECE_RATE, 0, other)
    const ctx = FakeContext.made[0]
    // The whole reading in one buffer: framing words, four digits' worth, the gaps between.
    expect(ctx.nodes[0].buffer!.length).toBe(sound!.length)
    expect(sound!.length / PIECE_RATE).toBeGreaterThan(1.2)
    expect(await settled(reading)).toBe(false)
    player.stopPlayback(her)
    expect(ctx.nodes[0].stopped).toBe(true)
    expect(await settled(reading)).toBe(true)
    expect(ctx.nodes[1].stopped).toBe(false)
    expect(await settled(screen)).toBe(false)
    expect(fetch).not.toHaveBeenCalled()
  })
})
