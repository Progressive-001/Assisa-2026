// A failed load of a screen's code (a new version went live while the page was open). `lazy()` remembers the
// failure for good, so only a reload of the page brings the screen back.

const NAME = 'ChunkLoadError'

/** True when `error` is the browser failing to fetch a piece of the app's code. */
export function isFailedLoad(error: unknown): boolean {
  if (!(error instanceof Error)) return false
  if (error.name === NAME) return true
  const said = error.message.toLowerCase()
  return said.includes('dynamically imported module') || said.includes('importing a module script failed') || said.includes('unable to preload css')
}

/** A screen's code, loaded when it is needed: if the load fails, the error is marked as a failed load
 *  here, where it is known to be one, whatever words the browser used for it. */
export function loadingCode<T>(load: () => Promise<T>): () => Promise<T> {
  return () =>
    load().catch((e: unknown) => {
      throw Object.assign(e instanceof Error ? e : new Error(String(e)), { name: NAME })
    })
}
