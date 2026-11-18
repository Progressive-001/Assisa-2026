// The one speaker of the page: it can hold its breath and carry on from the same spot, one voice
// never cuts another off, and stopping never leaves anything waiting. Runs in Node: the browser's
// sound is a stand-in, and no sound is made.
import { beforeEach, describe, expect, it, vi } from 'vitest'

/** A stand-in for the browser's sound: time moves only when told to, and stops while suspended. */
class FakeContext {
  static made: FakeContext[] = []
  state: 'running' | 'suspended' = 'running'
  currentTime = 0
  destination = {}
  onstatechange: (() => void) | null = null
  nodes: FakeNode[] = []
  suspends = 0
  resumes = 0
  constructor() {
    FakeContext.made.push(this)
  }
  createAnalyser() {
    return { fftSize: 0, connect() {}, getFloatTimeDomainData() {} }
  }
  createBuffer(_channels: number, length: number, rate: number) {
    return { duration: length / rate, copyToChannel() {} }
  }
  createBufferSource() {
    const node = new FakeNode(this)
    this.nodes.push(node)
    return node
  }
  async suspend() {
    this.suspends++
    this.state = 'suspended'
  }
  async resume() {
    this.resumes++
    this.state = 'running'
  }
  /** Let `seconds` of sound play (nothing plays while suspended). */
  play(seconds: number) {
    if (this.state !== 'running') return
    this.currentTime += seconds
    for (const n of this.nodes) n.tick()
  }
}
class FakeNode {
  buffer: { duration: number } | null = null
  onended: (() => void) | null = null
  startsAt = 0
  stopped = false
  ended = false
  private ctx: FakeContext
  constructor(ctx: FakeContext) {
    this.ctx = ctx
  }
  connect() {}
  start(at: number) {
    this.startsAt = at
  }
  stop() {
    this.stopped = true
  }
  tick() {
    if (this.ended || this.stopped || !this.buffer) return
    if (this.ctx.currentTime >= this.startsAt + this.buffer.duration) {
      this.ended = true
      this.onended?.()
    }
  }
}

const second = () => new Float32Array(24000)
const settled = async (p: Promise<void>) => {
  let done = false
  void p.then(() => (done = true))
  await Promise.resolve()
  await Promise.resolve()
  return done
}

async function freshPlayer() {
  vi.resetModules()
  FakeContext.made = []
  vi.stubGlobal('AudioContext', FakeContext)
  vi.stubGlobal('window', { addEventListener() {} })
  const player = await import('../../src/features/voice/tts/player')
  return { player, ctx: () => FakeContext.made[0] }
}

beforeEach(() => vi.unstubAllGlobals())

describe('the speaker', () => {
  it('plays pieces back to back, and says when each has ended', async () => {
    const { player, ctx } = await freshPlayer()
    const first = player.playChunk(second(), 24000, 0)
    const then = player.playChunk(second(), 24000, 0)
    expect(player.queuedSeconds()).toBeGreaterThan(1.9)
    ctx().play(1.1)
    expect(await settled(first)).toBe(true)
    expect(await settled(then)).toBe(false)
    ctx().play(1)
    expect(await settled(then)).toBe(true)
    expect(player.queuedSeconds()).toBe(0)
  })

  it('holds its breath and carries on from the very same spot: nothing is lost, nothing is said again', async () => {
    const { player, ctx } = await freshPlayer()
    const line = player.playChunk(second(), 24000, 0)
    ctx().play(0.4)
    player.pausePlayback()
    expect(ctx().state).toBe('suspended')
    expect(player.playbackPaused()).toBe(true)
    // However long the pause, no sound passes and the line hasn't ended.
    ctx().play(5)
    expect(ctx().currentTime).toBeCloseTo(0.4)
    expect(await settled(line)).toBe(false)
    const left = player.queuedSeconds()
    // On again: the rest plays, from where it stopped, with the same piece (never a new one).
    player.resumePlayback()
    expect(ctx().state).toBe('running')
    expect(player.queuedSeconds()).toBeCloseTo(left)
    expect(ctx().nodes).toHaveLength(1)
    ctx().play(0.7)
    expect(await settled(line)).toBe(true)
  })

  it('has nothing to pause when nothing is playing', async () => {
    const { player, ctx } = await freshPlayer()
    await player.soundAllowed()
    player.pausePlayback()
    expect(player.playbackPaused()).toBe(false)
    expect(ctx().suspends).toBe(0)
  })

  it('stopping tells whoever was waiting, at once (nothing is left waiting for ever)', async () => {
    const { player } = await freshPlayer()
    const line = player.playChunk(second(), 24000, 0)
    player.stopPlayback()
    expect(await settled(line)).toBe(true)
    expect(player.queuedSeconds()).toBe(0)
  })

  it('stopped while holding its breath: the speaker is free for the next voice', async () => {
    const { player, ctx } = await freshPlayer()
    void player.playChunk(second(), 24000, 0)
    player.pausePlayback()
    player.stopPlayback()
    expect(player.playbackPaused()).toBe(false)
    expect(ctx().state).toBe('running')
  })
})

describe('more than one voice on the page', () => {
  it('one never stops the other: stopping stops only your own sound', async () => {
    const { player, ctx } = await freshPlayer()
    const chat = player.newSpeaker()
    const screen = player.newSpeaker()
    expect(chat).not.toBe(screen)
    const chatLine = player.playChunk(second(), 24000, 0, chat)
    // The screen's voice stops itself before it starts (as every voice does): the conversation plays on.
    player.stopPlayback(screen)
    expect(await settled(chatLine)).toBe(false)
    expect(ctx().nodes[0].stopped).toBe(false)
    // And it knows to wait: someone else is still talking.
    expect(player.voiceBusy(screen)).toBe(true)
    expect(player.voiceBusy(chat)).toBe(false)
    ctx().play(1.1)
    expect(await settled(chatLine)).toBe(true)
    expect(player.voiceBusy(screen)).toBe(false)
  })

  it('a voice that starts while another is talking follows it, never over it', async () => {
    const { player, ctx } = await freshPlayer()
    const chat = player.newSpeaker()
    const screen = player.newSpeaker()
    void player.playChunk(second(), 24000, 0, chat)
    void player.playChunk(second(), 24000, 0.12, screen)
    const [first, next] = ctx().nodes
    expect(next.startsAt).toBeGreaterThanOrEqual(first.startsAt + 1)
  })

  it('stopping everything (leaving the page) stops them all', async () => {
    const { player } = await freshPlayer()
    const a = player.playChunk(second(), 24000, 0, player.newSpeaker())
    const b = player.playChunk(second(), 24000, 0, player.newSpeaker())
    player.stopPlayback()
    expect(await settled(a)).toBe(true)
    expect(await settled(b)).toBe(true)
  })
})

describe('sound the browser is holding back', () => {
  it('is not counted as said: a line waits for the sound to be let out', async () => {
    const { player, ctx } = await freshPlayer()
    await player.soundAllowed()
    // The browser pauses the page's sound itself, and won't start it until the customer taps.
    ctx().state = 'suspended'
    ctx().resume = async function (this: FakeContext) {
      this.resumes++
    }
    vi.useFakeTimers()
    const waiting = player.soundRunning(() => true, 1000)
    await vi.advanceTimersByTimeAsync(1200)
    expect(await waiting).toBe(false)
    // They tap: now it runs, and the line can be said.
    ctx().state = 'running'
    expect(await player.soundRunning(() => true, 1000)).toBe(true)
    vi.useRealTimers()
  })

  it('Safari on an iPhone: the end of a tap lets the sound out, and so does coming back to the page', async () => {
    vi.resetModules()
    FakeContext.made = []
    vi.stubGlobal('AudioContext', FakeContext)
    const onWindow: Record<string, () => void> = {}
    const onDocument: Record<string, () => void> = {}
    vi.stubGlobal('window', { addEventListener: (type: string, fn: () => void) => (onWindow[type] = fn) })
    vi.stubGlobal('document', { visibilityState: 'visible', addEventListener: (type: string, fn: () => void) => (onDocument[type] = fn) })
    const player = await import('../../src/features/voice/tts/player')
    await player.soundAllowed()
    const ctx = FakeContext.made[0]
    // iOS starts a page's sound only on the finger lifting (touchend, click), not on it going down.
    expect(Object.keys(onWindow)).toEqual(expect.arrayContaining(['pointerdown', 'touchend', 'click', 'keydown']))
    for (const event of ['touchend', 'click']) {
      ctx.state = 'suspended'
      onWindow[event]()
      expect(ctx.state).toBe('running')
    }
    // Back from another app: Safari left it suspended.
    ctx.state = 'suspended'
    onDocument.visibilitychange()
    expect(ctx.state).toBe('running')
  })

  it('stops waiting when the line is no longer wanted', async () => {
    const { player, ctx } = await freshPlayer()
    await player.soundAllowed()
    ctx().state = 'suspended'
    ctx().resume = async () => {}
    expect(await player.soundRunning(() => false, 60000)).toBe(false)
  })

  it('held on purpose is not "held back": she is only holding her breath', async () => {
    const { player } = await freshPlayer()
    void player.playChunk(second(), 24000, 0)
    player.pausePlayback()
    expect(await player.soundRunning(() => true, 50)).toBe(true)
  })
})
