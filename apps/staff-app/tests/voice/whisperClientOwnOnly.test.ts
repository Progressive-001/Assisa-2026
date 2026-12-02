// The page's side of the listening thread: a Bank-mode loader asking for our own server only reaches a load that is
// already under way, and a failed load can be tried again for a new customer. The thread is a fake: nothing loads.
import { beforeEach, describe, expect, it, vi } from 'vitest'

const posted: Array<{ type: string; ownOnly?: boolean; remote?: boolean }> = []
let terminated = 0
class FakeWorker {
  addEventListener() {}
  postMessage(message: { type: string; ownOnly?: boolean; remote?: boolean }) {
    posted.push(message)
  }
  terminate() {
    terminated += 1
  }
}

let client: typeof import('../../src/features/voice/stt/whisperClient')
beforeEach(async () => {
  posted.length = 0
  terminated = 0
  vi.stubGlobal('Worker', FakeWorker)
  vi.resetModules()
  client = await import('../../src/features/voice/stt/whisperClient')
})

describe('own server only reaches a load that is already under way', () => {
  it('a loader that did not ask starts the load; a Bank-mode loader then tells the thread, once the load is under way', () => {
    client.loadWhisper(true)
    expect(posted).toEqual([{ type: 'load', ownOnly: false }])
    // The model is still loading: not loaded twice, but the thread is told to use our own server only from now on.
    client.loadWhisper(true, true)
    expect(posted).toEqual([{ type: 'load', ownOnly: false }, { type: 'own-only' }])
  })

  it('the same when the model is already ready: the thread is told, so a later load cannot go elsewhere', () => {
    client.loadWhisper(true)
    client.whisperStatus.set({ state: 'ready' })
    client.loadWhisper(true, true)
    expect(posted.at(-1)).toEqual({ type: 'own-only' })
    expect(posted.filter((m) => m.type === 'load')).toHaveLength(1)
  })

  it('a loader that does not ask for it sends nothing to a load already under way', () => {
    client.loadWhisper(true, true)
    client.loadWhisper(true)
    expect(posted).toEqual([{ type: 'load', ownOnly: true }])
  })
})

describe('a failed load, for a new customer', () => {
  it('stays failed for the visit, until it is forgotten; then it is loaded again, from our own server only', () => {
    client.loadWhisper(true, true)
    client.whisperStatus.set({ state: 'error', message: 'could not be loaded' })
    client.loadWhisper(true, true)
    expect(posted.filter((m) => m.type === 'load')).toHaveLength(1)
    client.forgetLoadError()
    expect(client.whisperStatus.get().state).toBe('idle')
    client.loadWhisper(true, true)
    expect(posted.filter((m) => m.type === 'load')).toHaveLength(2)
    expect(posted.at(-1)).toEqual({ type: 'load', ownOnly: true })
  })

  it('forgetting changes nothing for a model that is loading or ready', () => {
    client.loadWhisper(true, true)
    client.forgetLoadError()
    expect(client.whisperStatus.get().state).toBe('loading')
    client.whisperStatus.set({ state: 'ready' })
    client.forgetLoadError()
    expect(client.whisperStatus.get().state).toBe('ready')
  })
})

describe('every loader in Bank Privacy Mode asks for our own server only', () => {
  it('no code asks for "own" without it (loadWhisper(true) alone would leave Hugging Face as a fallback)', async () => {
    const { readFileSync } = await import('node:fs')
    const files = ['../../src/features/voice/useVoice.ts', '../../../form-first/src/lib/onDeviceListening.ts']
    for (const file of files) {
      const source = readFileSync(new URL(file, import.meta.url), 'utf8')
      expect(source, file).not.toMatch(/loadWhisper\(true\)/)
    }
  })
})

describe('the public demo asks for the model from Hugging Face only, and never for own-server-only', () => {
  it('the load says remote, and own-only stays off', () => {
    client.loadWhisper(false, false, true)
    expect(posted).toEqual([{ type: 'load', ownOnly: false, remote: true }])
  })

  it('a bank-mode loader that comes after is told own-only, and a thread started again is own-only with no remote', () => {
    client.loadWhisper(false, false, true)
    client.loadWhisper(true, true)
    expect(posted.at(-1)).toEqual({ type: 'own-only' })
    client.stopWhisper()
    client.loadWhisper(true, true)
    expect(posted.at(-1)).toEqual({ type: 'load', ownOnly: true })
  })

  it('a bank-mode loader that came first is never turned remote by a demo loader', () => {
    client.loadWhisper(true, true)
    client.stopWhisper()
    client.loadWhisper(false, false, true)
    expect(posted.at(-1)).toEqual({ type: 'load', ownOnly: true })
  })

  it('the bank kiosk path never sends remote', () => {
    client.loadWhisper(true, true)
    expect(posted).toEqual([{ type: 'load', ownOnly: true }])
  })

  it('stopping ends the thread and leaves the model free to be asked for again', () => {
    client.loadWhisper(false, false, true)
    client.stopWhisper()
    expect(terminated).toBe(1)
    expect(client.whisperStatus.get().state).toBe('idle')
  })

  // The form screen's loaders (prepareOnDevice, startOnDeviceForm, transcribeOnDevice) and the demo's check are
  // tested by what they DO, with a fake client: form-first/src/lib/__tests__/onDeviceListening.test.ts and
  // autoListening.test.ts. useVoice.ts is a very large hook that cannot be driven here without a real microphone and
  // the paid voice services, so for it alone the source is read: it never gives `loadWhisper` a third (remote) argument.
  it("the staff app's own voice hook never asks for the remote source", async () => {
    const { readFileSync } = await import('node:fs')
    const source = readFileSync(new URL('../../src/features/voice/useVoice.ts', import.meta.url), 'utf8')
    const calls = [...source.matchAll(/loadWhisper\(([^)]*)\)/g)].map((m) => m[1].split(',').length)
    expect(calls.length).toBeGreaterThan(0)
    for (const count of calls) expect(count).toBeLessThanOrEqual(2)
  })
})
