// The store the real kiosk screen needs, filled in memory, for the landing page's demo.
//
// "Watch it fill the form" shows the demo a visitor gets at /try — the staff app's own KioskB, its
// ChatPanel, its bank form, its welcome art. Those are components of the staff console, and they read
// and write a store (app/store). This file is that store, for one demo, in memory:
//
//   · nothing is fetched and nothing is saved: no API, no localStorage, no AI, no voice service;
//   · a turn is the assistant's own rules (agent.ts, `respond`) — the same rules /try falls back to
//     when the AI isn't configured — so every line, every value and every box is the product's own;
//   · Assisa's speech stays off, so a screen is never held up waiting for a voice;
//   · the case after the read-back is the real case file (caseOps), so the staff side shows the same
//     checks, ticket and decision /try shows.

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { setKiosk } from '../../../../../staff-app/src/features/kiosk/kiosk'
import { setGuest } from '../../../../../staff-app/src/features/guest/guest'
import { StoreContext, type Store, type View } from '../../../../../staff-app/src/app/store'
import { waitForAssisa } from '../../../../../staff-app/src/ui/organisms/ChatPanel'
import { WORKFLOW } from '../../../../../staff-app/src/data/workflow'
import { kioskStart, respond } from '../../../../../staff-app/src/features/assistant/agent'
import { applyIdentity, applyTurn, withValue } from '../../../../../staff-app/src/features/request/requestOps'
import { applyCase, startCase } from '../../../../../staff-app/src/features/case/caseOps'
import { speaking } from '../../../../../staff-app/src/features/language/lines'
import type { AssistedRequest, CaseCheck, CaseFile, Staff } from '../../../../../staff-app/src/types'

/** Who the visitor is, for the form's own records — the same as at /try. */
const GUEST: Staff = { id: 'guest', name: 'Guest demo', role: 'Guest', branch: 'Demo' }

/**
 * The bank's own checks on this complaint, as /try makes them: the account, the statement, the
 * duplicate, and the ticket. The demo's pretend bank always finds the same thing — a duplicate debit —
 * so the case ends with a refund prepared for a staff member to approve.
 */
const DEMO_CHECKS: { kind: CaseCheck['kind']; fact: string }[] = [
  { kind: 'account', fact: 'Account found' },
  { kind: 'statement', fact: 'Debit of ₦18,500 · POS terminal' },
  { kind: 'duplicate', fact: 'Duplicate debit found' },
  { kind: 'ticket', fact: 'Complaint ticket opened' },
]

/** The case file as the demo's pretend bank answers it: a refund prepared, then approved by the visitor. */
function demoCase(approved = false, now = Date.now()): CaseFile {
  const done = (c: { kind: CaseCheck['kind']; fact: string }): CaseCheck => ({ ...c, state: 'done', at: now })
  return {
    ticket: 'CMP-4471',
    state: approved ? 'done' : 'approval',
    checks: [...DEMO_CHECKS.map(done), ...(approved ? [{ ...done({ kind: 'refund' as const, fact: 'Reversed the duplicate' }) }] : [])],
    outcome: approved ? 'refunded' : 'refund-ready',
    txn: { id: 'TXN-88214', amount: 18500, at: now, channel: 'POS terminal' },
    action: approved
      ? { kind: 'reverse-duplicate', amount: 18500, byAssisa: false, approvedBy: 'You, at the desk (demo)', at: now, ref: 'RV-2041' }
      : { kind: 'reverse-duplicate', amount: 18500, byAssisa: false },
    startedAt: now,
    ...(approved ? { doneAt: now } : {}),
  }
}

/** A brand-new request for the complaint form, as the kiosk starts one. */
function blank(): AssistedRequest {
  const now = Date.now()
  return {
    id: 'AR-DEMO01',
    workflowId: WORKFLOW.id,
    branch: 'Demo',
    staffName: 'Guest demo',
    createdAt: now,
    status: 'draft',
    phase: 'greet',
    asking: null,
    chat: [],
    notice: null,
    identity: { state: 'not-checked' },
    narrative: '',
    quarantined: 0,
    values: {},
    version: 0,
    confirmedVersion: null,
    handoff: 'print',
    channel: 'kiosk',
    idempotencyKey: 'demo',
    audit: [],
  }
}

/**
 * A store for the landing page's demo: requests in memory, nothing saved, no service called. `onChange`
 * is told whenever the conversation moves on, so the stage knows when to redraw and when to follow
 * Assisa to the bank's side.
 */
export function DemoStore({ children, onChange, onReady }: {
  children: ReactNode
  onChange?: (requests: AssistedRequest[]) => void
  /** Handed the store's own `converse`, so a demo driven from outside can answer as the customer. */
  onReady?: (converse: (text: string) => void) => void
}) {
  const [requests, setRequests] = useState<AssistedRequest[]>([])
  // The two switches the store's provider sets for /try itself (a guest, at the kiosk): the screen
  // says "Sandbox Bank" and the typing row is the kiosk's, only while they are on.
  useEffect(() => {
    setKiosk(true)
    setGuest(true)
  }, [])
  const latest = useRef<AssistedRequest[]>([])
  latest.current = requests
  useEffect(() => {
    onChange?.(requests)
    // `onChange` only ever redraws the stage; it returns nothing React should clean up.
  }, [requests, onChange])

  const update = useCallback((id: string, change: (r: AssistedRequest) => AssistedRequest) => {
    setRequests((all) => all.map((r) => (r.id === id ? speaking(r.language, () => change(r)) : r)))
  }, [])

  /** A new kiosk request: Assisa greets them and asks their name (the kiosk's own `kioskStart`). */
  const startKiosk = useCallback<Store['startKiosk']>((choice) => {
    const started = applyTurn(blank(), kioskStart(choice.choice, WORKFLOW, choice.met))
    const r = speaking(choice.language, () => started)
    setRequests((all) => [r, ...all])
    return r.id
  }, [])

  /** The customer said something: Assisa's own rules answer it (no AI, nothing leaves the page). */
  const converse = useCallback<Store['converse']>(
    (id, raw) => update(id, (r) => applyTurn(r, respond(r, raw))),
    [update],
  )

  // The conversation on screen, and the way to answer as the customer (the stage's script uses it).
  const live = requests.find((r) => !r.caseFile || r.caseFile.state === 'checking' || r.caseFile.state === 'approval')
  useEffect(() => {
    // The stage's script answers as the customer. It waits for her turn to finish first — her last line
    // shown, and a moment to read it (ChatPanel.waitForAssisa) — so the conversation reads as a
    // conversation: her question, then the answer, never the two crossing over each other.
    if (live) onReady?.((text: string) => void waitForAssisa().then(() => converse(live.id, text)))
  }, [live, converse, onReady])

  /** The bank's ID check at the desk (the demo's pretend one): the same call /try makes. */
  /**
   * Confirmed: Assisa looks into it in the bank's systems. The checks land one by one (the case panel
   * shows each as it finishes), the ticket is opened, and a refund waits for the staff member.
   *
   * Started once per request (`begun`), and the timers are only cleared when the whole demo unmounts,
   * not when the case file appears: that first step is what puts it there.
   */
  const begun = useRef(new Set<string>())
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), [])
  const confirmedId = requests.find((r) => r.phase === 'confirmed' && r.confirmedVersion !== null && !begun.current.has(r.id))?.id
  useEffect(() => {
    if (!confirmedId) return
    begun.current.add(confirmedId)
    const id = confirmedId
    update(id, (r) => startCase(r))
    DEMO_CHECKS.forEach((_, i) => {
      timers.current.push(
        window.setTimeout(() => {
          update(id, (r) =>
            applyCase(r, {
              ticket: i === DEMO_CHECKS.length - 1 ? 'CMP-4471' : r.caseFile?.ticket,
              state: 'checking',
              checks: DEMO_CHECKS.slice(0, i + 1).map((c) => ({ ...c, state: 'done' as const, at: Date.now() })),
              startedAt: r.caseFile?.startedAt ?? Date.now(),
            }),
          )
        }, 900 * (i + 1)),
      )
    })
    // The last check finishes, and the refund waits for a person at the desk.
    timers.current.push(window.setTimeout(() => update(id, (r) => applyCase(r, demoCase(false))), 900 * (DEMO_CHECKS.length + 1)))
    // Started once, as the customer confirms; the updates above are the demo's own.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [confirmedId])

  const identity = useCallback<Store['identity']>(
    (id, state, ref) => update(id, (r) => applyIdentity(r, state, ref)),
    [update],
  )
  const say = useCallback<Store['say']>((id, text) => update(id, (r) => applyTurn(r, { say: [text], phase: r.phase })), [update])
  const patch = useCallback<Store['patch']>((id, change) => update(id, (r) => ({ ...r, ...change })), [update])
  const setValue = useCallback<Store['setValue']>((id, key, value) => update(id, (r) => withValue(r, key, value, 'Customer')), [update])
  const noop = useCallback(() => {}, [])
  const idleView = useMemo<View>(() => ({ name: 'dashboard' }), [])

  const value = useMemo<Store>(
    () => ({
      session: GUEST,
      signIn: noop,
      signOut: noop,
      notice: null,
      requests,
      forms: [],
      view: idleView,
      go: noop,
      startRequest: noop,
      startKiosk,
      wipe: (id) => setRequests((all) => all.filter((r) => r.id !== id)),
      patch,
      setValue,
      converse,
      reviewName: noop,
      say,
      identity,
      readBack: noop,
      resume: noop,
      discard: noop,
      // Nothing of the demo is saved, so there is nothing to delete on a server.
      erase: () => Promise.resolve(undefined),
      remaining: 0,
      reconnecting: false,
      saving: { state: 'off', savedIds: new Set(), confirmedIds: new Set(), unsaved: 0, savedAt: 0 },
      retrySave: noop,
      refresh: () => Promise.resolve(false),
      // The demo holds one request at a time: there are no older ones to load.
      older: { more: false, loading: false },
      showOlder: () => Promise.resolve(),
      take: noop,
      duty: true,
      setDuty: noop,
      approveCase: (id) => {
        // The visitor, behind the counter, approves the refund Assisa prepared: the money goes back,
        // and Assisa tells the customer how it ended when they walk back to the kiosk.
        update(id, (r) => applyCase(r, demoCase(true)))
        return Promise.resolve(undefined)
      },
      declineCase: () => Promise.resolve(undefined),
      demoAnswers: {},
      setDemoAnswer: noop,
    }),
    [requests, idleView, noop, startKiosk, patch, setValue, converse, say, identity, update],
  )
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}
