import { createStore } from './modelStatus'

// Whether this browser can really give the on-device models a graphics card (WebGPU).
// `navigator.gpu` can exist while no adapter is usable, so it has to be asked for.

type Gpu = { requestAdapter: () => Promise<unknown | null> }

/** null until probed, then true/false. */
export const gpuAvailable = createStore<boolean | null>(null)

let probe: Promise<boolean> | null = null

export function probeGpu(): Promise<boolean> {
  probe ??= (async () => {
    const gpu = (globalThis.navigator as unknown as { gpu?: Gpu } | undefined)?.gpu
    if (!gpu) return false
    try {
      return !!(await gpu.requestAdapter())
    } catch {
      return false
    }
  })().then((ok) => {
    gpuAvailable.set(ok)
    return ok
  })
  return probe
}
