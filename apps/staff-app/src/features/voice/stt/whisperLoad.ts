// Choosing where the listening model runs, with a clock on every step that can hang. Pure: the model and the graphics
// card are passed in, so the loop is tested with fakes (tests/voice/whisperLoad.test.ts).

import type { Backend } from './listeningModel'

export type Transcriber = (audio: Float32Array, options?: Record<string, unknown>) => Promise<{ text: string } | { text: string }[]>

/** Getting the model onto the graphics card: longer than the proof, since the card compiles its programs. */
export const GPU_CREATE_MS = 30_000
/** The card is proved with one second of silence. A card that does not answer in this long is not trusted. */
export const GPU_PROOF_MS = 8_000

class TimedOut extends Error {}

function within<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new TimedOut(`no answer in ${ms} ms`)), ms)
  })
  return Promise.race([work, late]).finally(() => clearTimeout(timer))
}

export type LoadSteps = {
  backends: Backend[]
  create: (device: Backend['device'], dtype: Backend['dtype']) => Promise<Transcriber>
  /** Run the model once on silence (the card's proof). */
  proof: (asr: Transcriber) => Promise<unknown>
  /** Told as each step begins: a sign of life for the page, never audio or words. */
  onStage?: (stage: string) => void
  createMs?: number
  proofMs?: number
}

/** The first backend that works: the card (created and proved, each against the clock), else the processor. */
export async function loadBackend(steps: LoadSteps): Promise<{ asr: Transcriber; backend: Backend }> {
  let failure: unknown = new Error('no backend to try')
  for (const backend of steps.backends) {
    const { device, dtype } = backend
    steps.onStage?.(`create-${device}`)
    let asr: Transcriber | undefined
    try {
      if (device === 'webgpu') {
        // The card can hang as easily as fail, so it is given a time to answer; the processor is the way out.
        asr = await within(steps.create(device, dtype), steps.createMs ?? GPU_CREATE_MS)
        steps.onStage?.('proof-webgpu')
        await within(steps.proof(asr), steps.proofMs ?? GPU_PROOF_MS)
      } else {
        asr = await steps.create(device, dtype)
      }
      return { asr, backend }
    } catch (error) {
      failure = error
      // Let the failed model go (best effort): it must not keep the card busy while the processor takes over.
      try {
        await (asr as unknown as { dispose?: () => Promise<void> } | undefined)?.dispose?.()
      } catch {
        // Already gone.
      }
    }
  }
  throw failure
}
