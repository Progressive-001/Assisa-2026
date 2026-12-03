import { createContext, useContext } from 'react'
import type { AssistedRequest, FieldValue, IdentityState, Staff } from '../../types'
import type { Heard } from '../../features/voice/focus/turn'
import { IDLE_MS } from '../../features/staff/access'
import type { Storage } from '../../features/request/saved'
import type { FormRecord } from '../../features/forms/formsApi'
import type { DemoAnswer } from '../../features/resolve/investigate'
import type { DecisionResult } from '../../features/case/casesApi'
import type { ScreenResult } from '../../features/guest/formFirstEnd'

// Requests are saved through the API (server/requests.ts, PRD v1.2 §19). In the browser they live
// in memory only: nothing about a request is written to localStorage or any cache, and the screen is
// cleared on sign-out or timeout (PRD v1.2 §8, §11). The address of a page names only the page and a
// request's or form's own ID, never what is in it (app/address.ts), and returns to / on sign-out.

export type View =
  | { name: 'dashboard' }
  | { name: 'new'; id: string }
  | { name: 'requests' }
  | { name: 'request'; id: string }
  | { name: 'forms' }
  | { name: 'form'; id: string }

/** Inactivity before the session ends and drafts are cleared (the server ends it at the same time). */
export const TIMEOUT_MS = IDLE_MS
export const WARN_MS = 60_000

/** Saving the console's requests. `off`: not saved (the demo). `loading`: reading them after sign-in.
 *  `waiting`: the server can't be reached; what was entered stays on screen and is saved when it can be.
 *  `refused`: the server wouldn't take a change (it says why). */
export type SaveStatus = {
  state: 'off' | 'loading' | 'saving' | 'saved' | 'waiting' | 'refused'
  /** Where the server keeps them, once known. */
  storage?: Storage
  /** The requests already on the server. */
  savedIds: ReadonlySet<string>
  /** Those the server has in the version the customer confirmed: only then does the kiosk tell a
   *  customer the staff have their form (features/kiosk/sent.ts). */
  confirmedIds: ReadonlySet<string>
  /** Requests with changes not saved yet. */
  unsaved: number
  /** When the last save finished, to refresh what is shown from the server. */
  savedAt: number
  message?: string
}

export type Store = {
  session: Staff | null
  signIn: (staff: Staff) => void
  signOut: (reason?: string) => void
  notice: string | null
  requests: AssistedRequest[]
  /** The institution's forms, read from uploads (drafts, published and retired). */
  forms: FormRecord[]
  view: View
  go: (view: View) => void
  /** A new request, on the complaint form or on a published form, in English or Nigerian Pidgin. */
  startRequest: (formId?: string, language?: 'en' | 'pcm') => void
  /** The kiosk: a customer's form, with what they chose on the kiosk's screens. Its id, or nothing.
   *  `staff`: who it goes to, known at the start only when one staff member is on duty (otherwise the
   *  customer chooses at the end, set with `patch`). `met`: Assisa already introduced herself. */
  startKiosk: (choice: {
    formId?: string
    language: 'en' | 'pcm'
    choice: 'voice-or-text' | 'text-touch'
    staff?: string
    met?: boolean
    /** A form already filled in and confirmed on the form screen: the request holds its details and
     *  the confirmation, and no conversation (there was none). */
    filled?: ScreenResult
  }) => string | undefined
  /** The kiosk: the customer finished or walked away; their form leaves the tablet. */
  wipe: (id: string) => void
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
  /** A manager deletes a request for good, with every detail of its customer (a customer asked for
   *  their data to be deleted). On the server first; then it leaves this screen. Nothing when done;
   *  otherwise why not, in words. */
  erase: (id: string) => Promise<string | undefined>
  remaining: number
  /** The server can't check the sign-in just now (not signed out): the screen keeps everything and asks again. */
  reconnecting: boolean
  saving: SaveStatus
  /** Try saving again now (and again what the server refused). */
  retrySave: () => void
  /** Read the saved requests again, for what others saved meanwhile (the kiosk's forms). Changes
   *  not saved yet on this screen are kept. True when the server answered. */
  refresh: () => Promise<boolean>
  /** Older requests than the ones loaded: whether the server has more, and whether they are on
   *  their way. The list comes a page at a time, newest first. */
  older: { more: boolean; loading: boolean }
  /** Load the next page of older requests, and keep it on screen with the rest. */
  showOlder: () => Promise<void>
  /** "Take this one": a kiosk form for "Anyone available" becomes the signed-in staff member's. */
  take: (id: string) => void
  /** "On duty" (true) or "On a break" (false): whether the kiosk offers this staff member to its
   *  customers. Undefined until the server has answered (or with no server to keep it). */
  duty: boolean | undefined
  setDuty: (on: boolean) => void
  // ── After the form: Assisa looks into a complaint (features/resolve, features/case) ──
  /** A staff member approves the refund Assisa prepared (at the kiosk, only once the ID is checked),
   *  on the server, as whoever is signed in. The guest demo approves as "You, at the desk (demo)".
   *  The server's answer: done, or why not (decided elsewhere first, ID not checked, the same person
   *  who helped the customer, the bank didn't answer). Undefined: nothing to decide, or already on its way. */
  approveCase: (id: string) => Promise<DecisionResult | undefined>
  /** "I'll handle it": the staff member takes the case over; nothing is paid. Answered as approveCase. */
  declineCase: (id: string) => Promise<DecisionResult | undefined>
  /** Demo only: what the pretend bank's systems will answer for this request, chosen before the case starts. */
  demoAnswers: Readonly<Record<string, DemoAnswer>>
  setDemoAnswer: (id: string, answer: DemoAnswer) => void
}

export const StoreContext = createContext<Store | null>(null)

export function useStore() {
  const store = useContext(StoreContext)
  if (!store) throw new Error('useStore must be used inside <StoreProvider>')
  return store
}
