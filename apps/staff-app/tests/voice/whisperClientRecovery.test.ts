// The page's side of the listening thread when it hangs or loses the graphics card: the thread is ended, a new one
// starts on the processor, and the waiting recording goes again. The thread is a fake: nothing loads.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

type Msg = { type: string; ownOnly?: boolean; wasmOnly?: boolean; id?: number; audio?: Float32Array }
const threads: FakeWorker[] = []
class FakeWorker {
  posted: Msg[] = []
  ended = false
  private listener?: (e: MessageEvent) => void
  constructor() {
    threads.push(this)
  }
  addEventListener(_: string, fn: (e: MessageEvent) => void) {
    this.listener = fn
  }
  postMessage(m: Msg) {
    this.posted.push(m)
  }
  terminate() {
    this.ended = true
  }
  say(data: unknown) {
    this.listener?.({ data } as MessageEvent)
  }
}

let client: typeof import('../../src/features/voice/stt/whisperClient')
beforeEach(async () => {
  threads.length = 0
  vi.useFakeTimers()
  vi.stubGlobal('Worker', FakeWorker)
  vi.resetModules()
  client = await import('../../src/features/voice/stt/whisperClient')
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const loads = (t: FakeWorker) => t.posted.filter((m) => m.type === 'load')
const sentTo = (t: FakeWorker) => t.posted.find((m) => m.type === 'transcribe')!

describe('the card hangs or is lost after "ready"', () => {
  it('a recording with no answer: it is dropped, the thread is ended, a new one loads on the processor, and the next recording is heard there', async () => {
    client.loadWhisper(true, true)
    threads[0].say({ type: 'ready', device: 'webgpu' })
    const dropped = client.transcribe(new Float32Array(8).fill(0.5)).catch((e: Error) => e.message)
    expect(threads[0].posted.at(-1)?.type).toBe('transcribe')
    await vi.advanceTimersByTimeAsync(client.TRANSCRIBE_STALL_MS + 1)
    expect(threads[0].ended).toBe(true)
    expect(threads).toHaveLength(2)
    // The turn of that recording is over: it fails, and is never run again.
    expect(await dropped).toBe('listening did not answer')
    expect(threads[1].posted.some((m) => m.type === 'transcribe')).toBe(false)
    // The new thread loads on the processor, still from our own server only.
    expect(loads(threads[1])).toEqual([{ type: 'load', ownOnly: true, wasmOnly: true }])
    expect(client.whisperStatus.get().state).toBe('loading')
    threads[1].say({ type: 'ready', device: 'wasm' })
    const heard = client.transcribe(new Float32Array(8))
    threads[1].say({ type: 'text', id: sentTo(threads[1]).id, text: 'seven june' })
    expect(await heard).toBe('seven june')
    expect(client.whisperStatus.get().state).toBe('ready')
  })

  it('an error from the card while transcribing does the same at once, and the recording (still waited for) goes again', async () => {
    client.loadWhisper(true, true)
    threads[0].say({ type: 'ready', device: 'webgpu' })
    const heard = client.transcribe(new Float32Array(4))
    threads[0].say({ type: 'error', id: sentTo(threads[0]).id, message: 'device lost' })
    expect(threads).toHaveLength(2)
    threads[1].say({ type: 'text', id: sentTo(threads[1]).id, text: 'ok' })
    expect(await heard).toBe('ok')
  })

  it('a recording whose turn is over is not run again when the card is lost; one still waited for is', async () => {
    client.loadWhisper(true, true)
    threads[0].say({ type: 'ready', device: 'webgpu' })
    // Short: the screen gives up after about 20 seconds. Long (30 s of speech): it waits much longer.
    const over = client.transcribe(new Float32Array(16_000)).catch((e: Error) => e.message)
    const waited = client.transcribe(new Float32Array(16_000 * 30))
    await vi.advanceTimersByTimeAsync(30_000)
    const longId = threads[0].posted.filter((m) => m.type === 'transcribe')[1].id
    threads[0].say({ type: 'error', id: longId, message: 'device lost' })
    expect(await over).toBe('listening did not answer')
    const again = threads[1].posted.filter((m) => m.type === 'transcribe')
    expect(again).toHaveLength(1)
    threads[1].say({ type: 'text', id: again[0].id, text: 'still wanted' })
    expect(await waited).toBe('still wanted')
  })

  it('an error on the processor is only that recording failing: the thread stays', async () => {
    client.loadWhisper(true, true)
    threads[0].say({ type: 'ready', device: 'wasm' })
    const heard = client.transcribe(new Float32Array(4))
    threads[0].say({ type: 'error', id: sentTo(threads[0]).id, message: 'bad audio' })
    await expect(heard).rejects.toThrow('bad audio')
    expect(threads).toHaveLength(1)
  })

  it('a slow but working processor is not ended: the recording is dropped after the wait, the thread stays, and a late answer is ignored', async () => {
    client.loadWhisper(true, true)
    threads[0].say({ type: 'ready', device: 'wasm' })
    const dropped = client.transcribe(new Float32Array(4)).catch((e: Error) => e.message)
    const id = sentTo(threads[0]).id
    await vi.advanceTimersByTimeAsync(client.TRANSCRIBE_STALL_MS + 1)
    expect(await dropped).toBe('listening did not answer')
    expect(threads).toHaveLength(1)
    expect(threads[0].ended).toBe(false)
    expect(client.whisperStatus.get().state).toBe('ready')
    // The answer comes late: nobody is waiting, nothing happens. The next recording works on the same thread.
    threads[0].say({ type: 'text', id, text: 'too late' })
    const next = client.transcribe(new Float32Array(4))
    const nextId = threads[0].posted.filter((m) => m.type === 'transcribe').at(-1)!.id
    threads[0].say({ type: 'text', id: nextId, text: 'on time' })
    expect(await next).toBe('on time')
    expect(threads).toHaveLength(1)
  })
})

describe('a load that goes quiet', () => {
  it('on the card: after the wait, the processor', async () => {
    client.loadWhisper(true)
    await vi.advanceTimersByTimeAsync(client.LOAD_STALL_MS + 1)
    expect(threads).toHaveLength(2)
    expect(loads(threads[1])).toEqual([{ type: 'load', ownOnly: false, wasmOnly: true }])
  })

  it('every sign of life starts the wait again; on the processor already, it fails and says so', async () => {
    client.loadWhisper(true)
    await vi.advanceTimersByTimeAsync(client.LOAD_STALL_MS - 1000)
    threads[0].say({ type: 'alive' })
    await vi.advanceTimersByTimeAsync(client.LOAD_STALL_MS - 1000)
    expect(threads).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(2000)
    expect(threads).toHaveLength(2)
    await vi.advanceTimersByTimeAsync(client.LOAD_STALL_MS + 1)
    expect(client.whisperStatus.get().state).toBe('error')
    expect(threads[1].ended).toBe(true)
  })
})

describe('forgetLoadError', () => {
  it('clears a load that has gone quiet, so the next form starts a new load on the processor', async () => {
    client.loadWhisper(true, true)
    await vi.advanceTimersByTimeAsync(client.STUCK_FORGET_MS + 1)
    expect(client.whisperStatus.get().state).toBe('loading')
    client.forgetLoadError()
    expect(client.whisperStatus.get().state).toBe('idle')
    expect(threads[0].ended).toBe(true)
    client.loadWhisper(true, true)
    expect(threads).toHaveLength(2)
    expect(loads(threads[1])).toEqual([{ type: 'load', ownOnly: true, wasmOnly: true }])
  })

  it('leaves a load that is still being heard from alone', async () => {
    client.loadWhisper(true, true)
    await vi.advanceTimersByTimeAsync(client.STUCK_FORGET_MS - 1000)
    threads[0].say({ type: 'progress', progress: 0.4 })
    await vi.advanceTimersByTimeAsync(5000)
    client.forgetLoadError()
    expect(client.whisperStatus.get().state).toBe('loading')
    expect(threads[0].ended).toBe(false)
  })
})
