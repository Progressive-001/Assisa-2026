import { createContext, useContext } from 'react'
import type { AssistedRequest, FieldValue, IdentityState, Staff } from '../../types'
import type { Heard } from '../../features/voice/focus/turn'
import { IDLE_MS } from '../../features/staff/access'

// All state lives in memory. Nothing about a request is written to localStorage, the URL,
// or any cache, and everything is cleared on sign-out or timeout (PRD v1.2 §8, §11).

export type View =
  | { name: 'dashboard' }
  | { name: 'new'; id: string }
  | { name: 'requests' }
  | { name: 'request'; id: string }

/** Inactivity before the session ends and drafts are cleared (the server ends it at the same time). */
export const TIMEOUT_MS = IDLE_MS
export const WARN_MS = 60_000

export type Store = {
  session: Staff | null
  signIn: (staff: Staff) => void
  signOut: (reason?: string) => void
  notice: string | null
  requests: AssistedRequest[]
  view: View
  go: (view: View) => void
  startRequest: () => void
  patch: (id: string, change: Partial<AssistedRequest>, audit?: { action: string; detail?: string; actor?: string }) => void
  setValue: (id: string, key: string, value: Omit<FieldValue, 'at' | 'by'>, actor?: string) => void
  /** The customer says something; the assistant answers. */
  /** `spoken`: the message came from the microphone (so a name is said back to check it).
   *  `heard`: what focused listening knew about the voice (was it the customer's?). */
  converse: (id: string, text: string, spoken?: boolean, heard?: Heard) => void
  /** The staff member has reviewed a disputed name with the customer. */
  reviewName: (id: string) => void
  /** The assistant says something (e.g. a status update). */
  say: (id: string, text: string) => void
  /** Record the bank's identity check result; the assistant carries on or closes. */
  /** `profile`: details the bank's approved integration returns after the check (none in the demo). */
  identity: (id: string, state: IdentityState, ref?: string, profile?: Record<string, string>) => void
  /** Staff hand back to the assistant for the read-back. */
  readBack: (id: string, lead?: string) => void
  /** Staff filled in what the assistant was asking; carry on. */
  resume: (id: string) => void
  discard: (id: string) => void
  remaining: number
}

export const StoreContext = createContext<Store | null>(null)

export function useStore() {
  const store = useContext(StoreContext)
  if (!store) throw new Error('useStore must be used inside <StoreProvider>')
  return store
}
