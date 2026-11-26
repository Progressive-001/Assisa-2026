// A customer's right to their data, on the request's page (CustomerData.tsx): take a copy of
// everything held, or delete it. Deleting can't be taken back, so "Delete" only ever asks; only
// "yes", as the answer to that question, deletes.

export type DataStep = { step: 'idle' } | { step: 'confirm' } | { step: 'busy'; what: 'copy' | 'delete' } | { step: 'trouble'; message: string }
export type DataPress = 'copy' | 'delete' | 'yes' | 'keep'
export type DataRun = {
  /** Fetch the copy and hand it to the browser to save. */
  copy: () => Promise<void>
  /** Delete it on the server. Nothing when done; otherwise why not, in words. */
  erase: () => Promise<string | undefined>
}

export const COPY_TROUBLE = 'The copy couldn’t be made. Try again.'
export const NOT_DELETED = 'No connection. Nothing was deleted.'

/** One press: the next step on screen, then the answer. */
export async function pressData(now: DataStep, button: DataPress, run: DataRun, set: (s: DataStep) => void): Promise<void> {
  if (now.step === 'busy') return
  if (button === 'keep') return set({ step: 'idle' })
  if (button === 'delete') return set({ step: 'confirm' })
  if (button === 'copy') {
    set({ step: 'busy', what: 'copy' })
    try {
      await run.copy()
      set({ step: 'idle' })
    } catch {
      set({ step: 'trouble', message: COPY_TROUBLE })
    }
    return
  }
  if (now.step !== 'confirm') return
  set({ step: 'busy', what: 'delete' })
  const why = await run.erase().catch(() => NOT_DELETED)
  // Done: the request has left the screen (the store took it away), and this control with it.
  if (why) set({ step: 'trouble', message: why })
}
