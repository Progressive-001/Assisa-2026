import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { seedRequests } from '../../data/seed'
import { fieldDef } from '../../data/workflow'
import { afterIdentity, nextStep, opening, readback, respond } from '../../features/assistant/agent'
import { interpret, wantsAI } from '../../features/assistant/interpret'
import { redact } from '../../features/assistant/understand'
import { needsCheck } from '../../features/request/fields'
import { addAudit, addMessages, applyTurn, withValue } from '../../features/request/requestOps'
import { StoreContext, TIMEOUT_MS, type Store, type View } from './index'
import type { AssistedRequest, Staff } from '../../types'

// All state lives in memory. Nothing about a request is written to localStorage, the URL,
// or any cache, and everything is cleared on sign-out or timeout (PRD v1.2 §8, §11).

let nextId = 1042

export function StoreProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Staff | null>(null)
  const [requests, setRequests] = useState<AssistedRequest[]>([])
  const [view, setView] = useState<View>({ name: 'dashboard' })
  const [notice, setNotice] = useState<string | null>(null)
  const [remaining, setRemaining] = useState(TIMEOUT_MS)
  const lastActive = useRef(0)

  const signIn = useCallback((staff: Staff) => {
    setSession(staff)
    setRequests(seedRequests())
    setView({ name: 'dashboard' })
    setNotice(null)
    lastActive.current = Date.now()
  }, [])

  const signOut = useCallback((reason?: string) => {
    setSession(null)
    setRequests([]) // drafts and conversations leave memory with the session
    setView({ name: 'dashboard' })
    setNotice(reason ?? null)
    window.speechSynthesis?.cancel()
  }, [])

  // Inactivity timeout (PRD v1.2 §11, session timeout and safe screen lock).
  useEffect(() => {
    if (!session) return
    const touch = () => {
      lastActive.current = Date.now()
    }
    const events = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const
    events.forEach((e) => window.addEventListener(e, touch, { passive: true }))
    const timer = window.setInterval(() => {
      const left = TIMEOUT_MS - (Date.now() - lastActive.current)
      setRemaining(left)
      if (left <= 0) signOut('Signed out after 10 minutes without activity. Drafts were cleared.')
    }, 1000)
    return () => {
      events.forEach((e) => window.removeEventListener(e, touch))
      window.clearInterval(timer)
    }
  }, [session, signOut])

  const go = useCallback((next: View) => {
    setView(next)
    window.scrollTo({ top: 0 })
  }, [])

  const update = useCallback((id: string, change: (r: AssistedRequest) => AssistedRequest) => {
    lastActive.current = Date.now() // speaking counts as activity too
    setRequests((all) => all.map((r) => (r.id === id ? change(r) : r)))
  }, [])

  const patch = useCallback<Store['patch']>(
    (id, change, audit) => update(id, (r) => {
      const next = { ...r, ...change }
      return audit ? addAudit(next, audit.actor ?? r.staffName, audit.action, audit.detail) : next
    }),
    [update],
  )

  const setValue = useCallback<Store['setValue']>(
    (id, key, value, actor) => update(id, (r) => withValue(r, key, value, actor ?? r.staffName)),
    [update],
  )

  // The latest requests, for the AI step (which runs outside a state update).
  const latest = useRef(requests)
  useEffect(() => {
    latest.current = requests
  }, [requests])
  // One customer message at a time per request, in the order they were sent.
  const queue = useRef(new Map<string, Promise<void>>())

  const converse = useCallback<Store['converse']>(
    (id, text) => {
      const run = async () => {
        const now = latest.current.find((r) => r.id === id)
        if (!now || !wantsAI(now)) return update(id, (r) => applyTurn(r, respond(r, text)))
        // Show their message at once while the AI reads it; Assisa's rules check what comes back.
        update(id, (r) => ({ ...r, pending: redact(text).text }))
        const ai = await interpret(now, text)
        update(id, (r) => applyTurn({ ...r, pending: undefined }, respond(r, text, ai)))
      }
      const next = (queue.current.get(id) ?? Promise.resolve()).then(run, run)
      queue.current.set(id, next)
    },
    [update],
  )

  const say = useCallback<Store['say']>((id, text) => update(id, (r) => addMessages(r, 'assistant', [text])), [update])

  const identity = useCallback<Store['identity']>(
    (id, state, ref) =>
      update(id, (r) => {
        const label = { verified: 'Verified', 'not-verified': 'Not verified', unavailable: 'Check unavailable', 'not-checked': 'Not checked' }[state]
        const next = addAudit({ ...r, identity: { state, ref, at: Date.now() } }, 'Bank identity check (mock)', `Identity: ${label}`, ref ? `Opaque reference ${ref}` : undefined)
        return applyTurn(next, afterIdentity(state, r.values))
      }),
    [update],
  )

  const readBack = useCallback<Store['readBack']>(
    (id, lead) =>
      update(id, (r) => {
        const turn = readback(r.values)
        return applyTurn(r, { ...turn, say: lead ? [lead, ...turn.say] : turn.say })
      }),
    [update],
  )

  // Staff filled in what the assistant was asking for: thank the customer and move on.
  const resume = useCallback<Store['resume']>(
    (id) =>
      update(id, (r) => {
        if (r.phase !== 'ask' || !r.asking) return r
        const def = fieldDef(r.asking.key)
        const v = r.values[r.asking.key]
        if (!v?.value || needsCheck(def, v)) return r
        const next = nextStep(r.values)
        return applyTurn(r, { ...next, say: ['Thank you. The staff member has filled that in.', ...next.say] })
      }),
    [update],
  )

  const startRequest = useCallback(() => {
    if (!session) return
    const id = `AR-${nextId++}`
    const now = Date.now()
    const blank: AssistedRequest = {
      id,
      workflowId: 'txn-complaint',
      branch: session.branch,
      staffName: session.name,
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
      handoff: 'sandbox',
      idempotencyKey: crypto.randomUUID(),
      audit: [{ at: now, actor: session.name, action: 'Request started', detail: 'Transaction complaint' }],
    }
    setRequests((all) => [applyTurn(blank, opening()), ...all])
    setView({ name: 'new', id })
  }, [session])

  const discard = useCallback((id: string) => {
    window.speechSynthesis?.cancel()
    setRequests((all) => all.filter((r) => r.id !== id || r.status !== 'draft'))
    setView({ name: 'dashboard' })
  }, [])

  // Staff only see their own branch (PRD v1.2 §11, organisation/branch scoping).
  const scoped = useMemo(() => (session ? requests.filter((r) => r.branch === session.branch) : []), [requests, session])

  const value = useMemo<Store>(
    () => ({ session, signIn, signOut, notice, requests: scoped, view, go, startRequest, patch, setValue, converse, say, identity, readBack, resume, discard, remaining }),
    [session, signIn, signOut, notice, scoped, view, go, startRequest, patch, setValue, converse, say, identity, readBack, resume, discard, remaining],
  )
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}
