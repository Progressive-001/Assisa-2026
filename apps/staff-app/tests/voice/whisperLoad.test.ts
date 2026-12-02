// Where the listening model runs: the graphics card first, against a clock; the processor when the card fails or hangs.
// The model is a fake: nothing loads.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { backendsFor } from '../../src/features/voice/stt/listeningModel'
import { GPU_CREATE_MS, GPU_PROOF_MS, loadBackend, type Transcriber } from '../../src/features/voice/stt/whisperLoad'

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

const fake = (name: string): Transcriber => async () => ({ text: name })
const never = () => new Promise<never>(() => {})

describe('choosing a backend', () => {
  it('a card that answers is used, with the measured form', async () => {
    const made: string[] = []
    const out = await loadBackend({ backends: backendsFor(true), create: async (d, t) => (made.push(`${d}/${t}`), fake(d)), proof: async () => ({}) })
    expect(out.backend).toEqual({ device: 'webgpu', dtype: 'q8' })
    expect(made).toEqual(['webgpu/q8'])
  })

  it('no card: the processor, and no proof is run', async () => {
    const proof = vi.fn(async () => ({}))
    const out = await loadBackend({ backends: backendsFor(false), create: async (d) => fake(d), proof })
    expect(out.backend.device).toBe('wasm')
    expect(proof).not.toHaveBeenCalled()
  })

  it('a card that fails the proof falls back to the processor, and the failed model is let go', async () => {
    const dispose = vi.fn(async () => {})
    const out = await loadBackend({
      backends: backendsFor(true),
      create: async (d) => (d === 'webgpu' ? Object.assign(fake(d), { dispose }) : fake(d)),
      proof: async () => {
        throw new Error('device lost')
      },
    })
    expect(out.backend.device).toBe('wasm')
    expect(dispose).toHaveBeenCalledOnce()
  })

  it('a proof that never answers is given up on after its time, then the processor', async () => {
    const stages: string[] = []
    const pending = loadBackend({ backends: backendsFor(true), create: async (d) => fake(d), proof: never, onStage: (s) => stages.push(s) })
    await vi.advanceTimersByTimeAsync(GPU_PROOF_MS - 1)
    expect(stages).toEqual(['create-webgpu', 'proof-webgpu'])
    await vi.advanceTimersByTimeAsync(2)
    const out = await pending
    expect(out.backend.device).toBe('wasm')
    expect(stages.at(-1)).toBe('create-wasm')
  })

  it('a card that never even gets the model created is given up on too', async () => {
    const pending = loadBackend({ backends: backendsFor(true), create: (d) => (d === 'webgpu' ? never() : Promise.resolve(fake(d))), proof: async () => ({}) })
    await vi.advanceTimersByTimeAsync(GPU_CREATE_MS + 1)
    expect((await pending).backend.device).toBe('wasm')
  })

  it('the processor failing too is the failure told, so the page says listening is not available', async () => {
    const pending = loadBackend({
      backends: backendsFor(true),
      create: async (d) => {
        if (d === 'wasm') throw new Error('no wasm')
        return fake(d)
      },
      proof: async () => {
        throw new Error('lost')
      },
    })
    await expect(pending).rejects.toThrow('no wasm')
  })
})
