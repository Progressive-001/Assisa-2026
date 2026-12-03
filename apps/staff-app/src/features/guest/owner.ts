// Whether this browser is the owner's, so the owner can try "Upload your own form" many times a day.
//
// The server decides (GET /api/demo/form answers { owner } from the owner's stats sign-in cookie,
// server/statsKey.ts), and it still caps the owner at 20 forms a day. The browser only asks once, and
// stops blocking repeats here (spent.ts, the upload box) when the answer is yes. A visitor is never
// told anything: the answer is false, and nothing changes for them.
import { useSyncExternalStore } from 'react'
import { guestHeaders } from './guest'

let owner = false
let asked = false
const listeners = new Set<() => void>()

/** Whether the server said this browser is the owner's. False until it has said so. */
export const isOwner = () => owner

/** Ask the server once. Nothing is thrown: a failed ask means a visitor, and is tried again next time. */
export function loadOwner() {
  if (asked) return
  asked = true
  void fetch('/api/demo/form', { headers: guestHeaders(), cache: 'no-store' })
    .then((res) => (res.ok ? (res.json() as Promise<{ owner?: unknown }>) : Promise.reject(new Error(String(res.status)))))
    .then((got) => setOwner(got.owner === true))
    .catch(() => {
      asked = false
    })
}

/** Tell the page who is here (and for tests). */
export function setOwner(on: boolean) {
  if (owner === on) return
  owner = on
  for (const l of listeners) l()
}

/** Watch for the answer, so a screen redraws when it comes. */
export function watchOwner(listener: () => void): () => void {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

export const useOwner = (): boolean => useSyncExternalStore(watchOwner, isOwner, isOwner)

/** For tests: nobody is the owner, and nothing has been asked. */
export function forgetOwner() {
  owner = false
  asked = false
  for (const l of listeners) l()
}
