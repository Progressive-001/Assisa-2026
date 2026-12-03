import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { field, formById, formOf, MISSING_FORM } from '../../data/forms'
import { clearForms, loadForms, useForms } from '../../features/forms/formsApi'
import { kioskStart, nextStep, opening, readback, respond } from '../../features/assistant/agent'
import { KEEP_ALIVE_MS, setKiosk } from '../../features/kiosk/kiosk'
import { interpret, wantsAI } from '../../features/assistant/interpret'
import { replyFor, wantsReply } from '../../features/assistant/converse'
import { redact } from '../../features/assistant/understand'
import { needsCheck } from '../../features/request/fields'
import { addAudit, addMessages, applyIdentity, applyTurn, deskIdentity, inLanguage, reopened, resolveIdentity, withValue } from '../../features/request/requestOps'
import { takeOver } from '../../features/kiosk/desk'
import { sendDuty } from '../../features/staff/duty'
import { setAddress, viewAt, viewHere } from '../address'
import { StoreContext, TIMEOUT_MS, type SaveStatus, type Store, type View } from './index'
import type { AssistedRequest, Staff } from '../../types'
import { scrollToTop } from '../../lib/smoothScroll'
import { setGuest } from '../../features/guest/guest'
import { visibleRequests } from '../../features/staff/access'
import { fetchMe, reconnectDelay, signOutOnServer } from '../../features/staff/staffApi'
import { changeRequest, changeToSave, confirmedOn, createRequest, discardRequest, eraseRequest, goneFrom, loadRequests, mergeSaved, newRequestId, savedForm, SaveError, type Storage } from '../../features/request/saved'
import { lines, speaking, type Language } from '../../features/language/lines'
import type { DemoAnswer } from '../../features/resolve/investigate'
import { applyCase, applyDecision, caseStopped, decisionToTell, sayDecision, startCase, type DecisionsSeen } from '../../features/case/caseOps'
import { investigatesHere } from '../../features/case/investigateHere'
import { confirmedFromScreen } from '../../features/guest/formFirstEnd'
import { bankConnected } from '../../features/bank/connected'
import { DEMO_APPROVER, unverifiedAtKiosk } from '../../features/case/caseRules'
import { caseNow, decideCase, investigateOnServer, type DecisionResult } from '../../features/case/casesApi'

/** Every line Assisa says. */
const L = lines

/** Who a guest is, for the request's records ("Try the demo"). */
const GUEST: Staff = { id: 'guest', name: 'Guest demo', role: 'Guest', branch: 'Demo' }

// Requests are saved through the API (server/requests.ts). In the browser they live in memory only:
// nothing about a request is written to localStorage, the URL or any cache, and the screen is
// cleared on sign-out or timeout (PRD v1.2 §8, §11).

/** After a change, wait this long for more before saving (a conversation changes a lot at once). */
const SAVE_AFTER_MS = 700
/** When the server can't be reached, try again after these waits (then every minute). */
const RETRY_MS = [2000, 5000, 15000, 30000, 60000]
/** The parts of a request set when it is started, sent again if the server already has it. */
const FIXED = ['id', 'workflowId', 'branch', 'staffName', 'createdAt', 'idempotencyKey'] as const
const NOT_SAVING: SaveStatus = { state: 'off', savedIds: new Set(), confirmedIds: new Set(), unsaved: 0, savedAt: 0 }
/** The requests in one page of the list, and the most the server gives at once (server/requests.ts). */
const PAGE = 200
const MAX_LIST = 500
/** Between the steps of looking into a complaint, so the customer can follow each one. */
const CASE_PACE_MS = 1000
/** While a case on this screen waits for a decision, ask the server this often whether it was made
 *  elsewhere (another console, a one-tap link). */
const CASE_POLL_MS = 3000

const wait = (ms: number) => new Promise<void>((done) => window.setTimeout(done, ms))

export function StoreProvider({ children, guest = false, kiosk = false, addressed = false }: {
  children: ReactNode
  /** The staff console: each page has its own address (app/address.ts), so Back, Forward and a
   *  reload work. The kiosk, the demo and an approval link are one page each: not for them. */
  addressed?: boolean
  /** "Try the demo": no sign-in, nothing saved. With `kiosk`, the kiosk in demo mode. */
  guest?: boolean
  /** The branch kiosk: a staff member signs in to start it; then one customer at a time, each form
   *  wiped from the tablet as soon as it is finished, and no other request ever loaded onto it. */
  kiosk?: boolean
}) {
  const [session, setSession] = useState<Staff | null>(guest ? GUEST : null)
  // A guest from the first render: the flag decides whose headers a page request carries, and a form's
  // pages are asked for as soon as a form is chosen. Set in an effect (as it was) the first request
  // went out as a signed-in staff member's and was refused, leaving the panel an empty sketch.
  if (guest) setGuest(true)
  const [requests, setRequests] = useState<AssistedRequest[]>([])
  const [view, setView] = useState<View>(() => (addressed ? viewHere() : { name: 'dashboard' }))
  /** Show a page; in the console its address follows (a new step for Back, or in place). */
  const show = useCallback(
    (next: View, how: 'push' | 'replace' = 'push') => {
      setView(next)
      if (addressed) setAddress(next, how)
    },
    [addressed],
  )
  // Back and Forward: the page at the address the browser went to. An address that isn't a page
  // (mistyped) becomes the dashboard's.
  useEffect(() => {
    if (!addressed) return
    if (!viewAt(window.location.pathname)) setAddress({ name: 'dashboard' }, 'replace')
    const moved = () => setView(viewHere())
    window.addEventListener('popstate', moved)
    return () => window.removeEventListener('popstate', moved)
  }, [addressed])
  const [notice, setNotice] = useState<string | null>(null)
  const [remaining, setRemaining] = useState(TIMEOUT_MS)
  const [duty, setDutyState] = useState<boolean | undefined>(undefined)
  const lastActive = useRef(0)

  // A staff account's session lives on the server too (an httpOnly cookie): it is told of activity
  // (at most every 30 s) so both time out together, and ended there on sign-out.
  const accountSession = useRef(false)
  const lastPing = useRef(0)
  // "Can't check your sign-in right now" (503) is not "signed out": the session, the drafts and the
  // conversation stay as they are, a calm note shows, and the check is asked again with a longer pause each time.
  const [reconnecting, setReconnecting] = useState(false)
  const reconnectTimer = useRef(0)
  const reconnectTries = useRef(0)

  // ── Saving (not in the demo) ──
  const [saving, setSaving] = useState<SaveStatus>(NOT_SAVING)
  // The latest requests, for saving and for the AI step (which run outside a state update).
  const latest = useRef(requests)
  useEffect(() => {
    latest.current = requests
  }, [requests])
  const staffRef = useRef<Staff | null>(null)
  /** Each request as the server last had it. */
  const onServer = useRef(new Map<string, Record<string, unknown>>())
  const loaded = useRef(false)
  const storage = useRef<Storage | undefined>(undefined)
  /** Where the next page of older requests starts; none when everything is loaded. */
  const olderFrom = useRef<string | undefined>(undefined)
  /** Older pages have been loaded: where the next one starts is then theirs to say, not a refresh's. */
  const pagedOlder = useRef(false)
  const loadingOlder = useRef(false)
  const [older, setOlder] = useState({ more: false, loading: false })
  const toDiscard = useRef(new Set<string>())
  /** Changes the server refused, and why: not sent again until staff try again. */
  const refused = useRef(new Map<string, string>())
  const running = useRef<Promise<boolean> | null>(null)
  const again = useRef(false)
  const failures = useRef(0)
  const retryTimer = useRef(0)
  /** The latest `flush`, for the retry timer it sets for itself. */
  const flushRef = useRef<() => Promise<boolean>>(() => Promise.resolve(true))
  /** Saves finished so far: a refresh that overlapped one is set aside (it may be out of date). */
  const saves = useRef(0)

  /** How many requests have changes the server doesn't have yet. */
  const unsavedIn = useCallback(
    (list: AssistedRequest[]) =>
      list.filter((r) => !r.example && JSON.stringify(savedForm(r)) !== JSON.stringify(onServer.current.get(r.id))).length + toDiscard.current.size,
    [],
  )

  /** Save what changed in `list` (default: what is on screen), for `staff`. True when all of it is saved. */
  const save = useCallback(async (staff: Staff, list?: AssistedRequest[]): Promise<boolean> => {
    if (!loaded.current) {
      const got = await loadRequests(staff)
      storage.current = got.storage
      onServer.current = new Map(got.requests.map((r) => [r.id, savedForm(r)]))
      loaded.current = true
      olderFrom.current = got.next
      setOlder({ more: !!got.next, loading: false })
      // Anything started while the server couldn't be reached stays, alongside what it has.
      setRequests((here) => {
        const ids = new Set(here.map((r) => r.id))
        return [...here, ...got.requests.filter((r) => !ids.has(r.id)).map(reopened)]
      })
    }
    for (const id of [...toDiscard.current]) {
      await discardRequest(staff, id).catch((e: unknown) => {
        if (!(e instanceof SaveError && e.status === 404)) throw e
      })
      toDiscard.current.delete(id)
      onServer.current.delete(id)
    }
    for (const r of list ?? latest.current) {
      if (r.example || refused.current.has(r.id)) continue
      const form = savedForm(r)
      let before = onServer.current.get(r.id)
      try {
        if (!before) {
          try {
            await createRequest(staff, form)
          } catch (e) {
            // Saved already (its answer was lost on the way): send it as a change instead.
            if (!(e instanceof SaveError && e.status === 409)) throw e
            before = Object.fromEntries(FIXED.map((k) => [k, form[k]]))
          }
        }
        if (before) {
          const change = changeToSave(before, form)
          if (Object.keys(change).length) await changeRequest(staff, r.id, change)
        }
        onServer.current.set(r.id, form)
      } catch (e) {
        if (e instanceof SaveError && !e.retry) refused.current.set(r.id, e.message)
        else throw e
      }
    }
    saves.current += 1
    return refused.current.size === 0
  }, [])

  const report = useCallback(
    (trouble?: unknown) => {
      const firstRefusal = [...refused.current.entries()][0]
      // The server answered, but won't let this console in (e.g. the staff session has ended).
      const shut = trouble instanceof SaveError && !trouble.retry
      setSaving({
        state: shut ? 'refused' : trouble ? 'waiting' : firstRefusal ? 'refused' : 'saved',
        storage: storage.current,
        savedIds: new Set(onServer.current.keys()),
        confirmedIds: confirmedOn(onServer.current),
        unsaved: unsavedIn(latest.current),
        savedAt: trouble ? 0 : Date.now(),
        message: shut
          ? `Saved requests aren’t available: ${trouble.message}. What you’ve entered stays on this screen.`
          : trouble
          ? loaded.current
            ? 'Saved requests can’t be reached right now. What you’ve entered stays on this screen and is saved as soon as the connection is back.'
            : 'Saved requests can’t be loaded right now. You can still start a new request: it is saved as soon as the connection is back.'
          : firstRefusal
            ? `${firstRefusal[0]} couldn’t be saved: ${firstRefusal[1]}.`
            : undefined,
      })
    },
    [unsavedIn],
  )

  /** Save now, for the signed-in staff member; one save at a time (a change during one goes next). */
  const flush = useCallback((): Promise<boolean> => {
    const staff = staffRef.current
    if (!staff || guest) return Promise.resolve(true)
    if (running.current) {
      again.current = true
      return running.current
    }
    window.clearTimeout(retryTimer.current)
    setSaving((s) => ({ ...s, state: loaded.current ? 'saving' : 'loading' }))
    const run = async () => {
      let ok = true
      do {
        again.current = false
        ok = await save(staff)
      } while (again.current && staffRef.current === staff)
      return ok
    }
    const done = run()
      .then(
        (ok) => {
          failures.current = 0
          if (staffRef.current === staff) report()
          return ok
        },
        (e: unknown) => {
          failures.current += 1
          if (staffRef.current !== staff) return false
          report(e)
          // Refused (not down): trying again by itself won't help; "Try again now" still can.
          if (e instanceof SaveError && !e.retry) return false
          // The server or the connection is down: try again by itself, waiting a little longer each time.
          retryTimer.current = window.setTimeout(() => void flushRef.current(), RETRY_MS[Math.min(failures.current, RETRY_MS.length) - 1])
          return false
        },
      )
      .finally(() => {
        running.current = null
      })
    running.current = done
    return done
  }, [guest, save, report])
  useEffect(() => {
    flushRef.current = flush
  }, [flush])

  const retrySave = useCallback(() => {
    refused.current.clear()
    failures.current = 0
    void flush()
  }, [flush])

  // Save shortly after each change.
  useEffect(() => {
    if (!session || guest) return
    const timer = window.setTimeout(() => void flush(), SAVE_AFTER_MS)
    return () => window.clearTimeout(timer)
  }, [requests, session, guest, flush])

  // Back online: save. Closing the tab with changes not saved yet: the browser asks first.
  useEffect(() => {
    if (guest) return
    const online = () => void flush()
    const leaving = (e: BeforeUnloadEvent) => {
      if (staffRef.current && unsavedIn(latest.current) > 0) e.preventDefault()
    }
    window.addEventListener('online', online)
    window.addEventListener('beforeunload', leaving)
    return () => {
      window.removeEventListener('online', online)
      window.removeEventListener('beforeunload', leaving)
    }
  }, [guest, flush, unsavedIn])

  const signIn = useCallback(
    (staff: Staff) => {
      staffRef.current = staff
      onServer.current = new Map()
      // The kiosk never loads the branch's other requests onto a public tablet: only its own.
      loaded.current = kiosk
      storage.current = undefined
      olderFrom.current = undefined
      pagedOlder.current = false
      setOlder({ more: false, loading: false })
      toDiscard.current.clear()
      refused.current.clear()
      failures.current = 0
      setSession(staff)
      setRequests([])
      // Signed in (or back in after a reload): the page at this address, so a reload keeps their place
      // and a colleague's link opens what it points to.
      setView(addressed ? viewHere() : { name: 'dashboard' })
      setNotice(null)
      setSaving({ ...NOT_SAVING, state: 'loading' })
      lastActive.current = Date.now()
      lastPing.current = Date.now()
      accountSession.current = !!staff.email
      void flush()
      // The institution's forms (published ones are offered for new requests).
      if (!guest) void loadForms(staff).catch(() => {})
      // Signed in at the desk: on duty, so the kiosk offers them (not on the kiosk's own tablet). A
      // staff account's sign-in already counts on the server; this only asks (and keeps "On a break"
      // after a reload). The demo sign-in has no server session, so it says so itself.
      setDutyState(undefined)
      if (!guest && !kiosk) {
        void sendDuty(staff, staff.email ? undefined : true).then((on) => {
          if (staffRef.current === staff) setDutyState(on)
        })
      }
    },
    [flush, guest, kiosk, addressed],
  )

  const signOut = useCallback(
    (reason?: string) => {
      const staff = staffRef.current
      const last = latest.current
      const wasLoaded = loaded.current
      const account = accountSession.current
      accountSession.current = false
      staffRef.current = null
      window.clearTimeout(retryTimer.current)
      window.clearTimeout(reconnectTimer.current)
      reconnectTries.current = 0
      setReconnecting(false)
      setSession(null)
      setRequests([]) // drafts and conversations leave the browser's memory with the session
      show({ name: 'dashboard' }, 'replace') // and the address bar no longer names a request
      setNotice(reason ?? 'Signed out.')
      setSaving(NOT_SAVING)
      setDutyState(undefined)
      clearForms()
      window.speechSynthesis?.cancel()
      if (!staff || guest || !wasLoaded) {
        if (account) {
          void signOutOnServer().then((partly) => {
            if (partly && !staffRef.current) setNotice(`${reason ?? 'Signed out.'} ${partly}`)
          })
        }
        return
      }
      // Save the last changes first (after any save already on its way), then end the session on the
      // server (a staff account's), then say whether it worked.
      void (running.current ?? Promise.resolve(true))
        .then(() => save(staff, last))
        .catch(() => false)
        .then(async (ok) => {
          const partly = account ? await signOutOnServer() : undefined
          if (staffRef.current) return // someone signed in again meanwhile
          setNotice(`${reason ?? 'Signed out.'} ${ok ? 'Your requests are saved.' : 'Some recent changes couldn’t be saved.'}${partly ? ` ${partly}` : ''}`)
        })
    },
    [guest, save, show],
  )

  /** Ask whether the server still has this session. Signed out only when it SAYS so; when it can't tell
   *  (503), nothing is lost or paused: a note shows and the question is asked again, after a longer pause each time. */
  const checkSession = useCallback(
    function check(ended: string) {
      window.clearTimeout(reconnectTimer.current)
      void fetchMe().then((me) => {
        if (!accountSession.current) return
        if (me.mode === 'unavailable') {
          setReconnecting(true)
          reconnectTimer.current = window.setTimeout(() => check(ended), reconnectDelay(reconnectTries.current))
          reconnectTries.current += 1
          return
        }
        reconnectTries.current = 0
        setReconnecting(false)
        if (me.mode === 'accounts' && !me.staff) signOut(ended)
      })
    },
    [signOut],
  )

  // The kiosk: no inactivity sign-out (it waits for customers all day; it wipes each customer's form
  // itself). It keeps its staff session alive instead; when the server ends it anyway (a working day
  // at most), the kiosk pauses until a staff member signs in again.
  useEffect(() => {
    if (!session || !kiosk) return
    setKiosk(true)
    const timer = window.setInterval(() => {
      if (!accountSession.current) return
      checkSession('The kiosk is paused: a staff member needs to sign in again.')
    }, KEEP_ALIVE_MS)
    return () => {
      window.clearInterval(timer)
      window.clearTimeout(reconnectTimer.current)
      setKiosk(false)
    }
  }, [session, kiosk, signOut, checkSession])

  // Inactivity timeout (PRD v1.2 §11, session timeout and safe screen lock). Not for a guest: the
  // demo has its own time limit, and nothing real is on screen. Not for the kiosk (above).
  useEffect(() => {
    if (!session || guest || kiosk) return
    const touch = () => {
      lastActive.current = Date.now()
    }
    const events = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const
    events.forEach((e) => window.addEventListener(e, touch, { passive: true }))
    const timer = window.setInterval(() => {
      const now = Date.now()
      const left = TIMEOUT_MS - (now - lastActive.current)
      setRemaining(left)
      if (left <= 0) return signOut(`Signed out after ${Math.round(TIMEOUT_MS / 60_000)} minutes without activity.`)
      if (accountSession.current && lastActive.current > lastPing.current && now - lastPing.current >= 30_000) {
        lastPing.current = now
        // The server ended the session (timed out, signed out elsewhere, or the account changed).
        checkSession('Your session ended. Please sign in again.')
      }
    }, 1000)
    return () => {
      events.forEach((e) => window.removeEventListener(e, touch))
      window.clearInterval(timer)
      window.clearTimeout(reconnectTimer.current)
    }
  }, [session, signOut, guest, kiosk, checkSession])

  const go = useCallback((next: View) => {
    show(next)
    // A jump, through Lenis, so a glide still running can't carry on down the new page.
    scrollToTop()
  }, [show])

  const update = useCallback((id: string, change: (r: AssistedRequest) => AssistedRequest) => {
    lastActive.current = Date.now() // speaking counts as activity too
    // Every change to a conversation is made in its own language: what Assisa says comes from it.
    setRequests((all) => all.map((r) => (r.id === id ? speaking(r.language, () => change(r)) : r)))
  }, [])

  const patch = useCallback<Store['patch']>(
    (id, change, audit) => update(id, (r) => {
      // Another language chosen: from here on Assisa speaks it (a new greeting before the customer
      // has said anything; the open question again, part-way through).
      const next = inLanguage(r, { ...r, ...change })
      return audit ? addAudit(next, audit.actor ?? r.staffName, audit.action, audit.detail) : next
    }),
    [update],
  )

  const setValue = useCallback<Store['setValue']>(
    (id, key, value, actor) => update(id, (r) => withValue(r, key, value, actor ?? r.staffName)),
    [update],
  )

  // One customer message at a time per request, in the order they were sent.
  const queue = useRef(new Map<string, Promise<void>>())

  const converse = useCallback<Store['converse']>(
    (id, text, spoken, heard) => {
      const run = async () => {
        const now = latest.current.find((r) => r.id === id)
        const how = { spoken, heard }
        // Words that may be someone else's (another voice, or two at once) are checked by Assisa's
        // own rules only: they aren't sent to the AI, or shown while it reads.
        const doubtful = !!heard && (heard.focus === 'unsure' || heard.overlap)
        // Bank Privacy Mode: her own rules first. Only when they did nothing with it (a question, a
        // worry, small talk) is a reply in her words asked for, from the de-identified sentence
        // (features/assistant/converse.ts); it sets nothing, and her rules still decide.
        if (now && !doubtful && wantsReply(now, respond(now, text, undefined, how))) {
          update(id, (r) => ({ ...r, pending: redact(text).text }))
          const words = await replyFor(now, text)
          return update(id, (r) => applyTurn({ ...r, pending: undefined }, respond(r, text, words, how)))
        }
        if (!now || !wantsAI(now) || doubtful) return update(id, (r) => applyTurn(r, respond(r, text, undefined, how)))
        // Show their message at once while the AI reads it; Assisa's rules check what comes back.
        update(id, (r) => ({ ...r, pending: redact(text).text }))
        const ai = await interpret(now, text)
        update(id, (r) => applyTurn({ ...r, pending: undefined }, respond(r, text, ai, how)))
      }
      const next = (queue.current.get(id) ?? Promise.resolve()).then(run, run)
      queue.current.set(id, next)
    },
    [update],
  )

  const say = useCallback<Store['say']>((id, text) => update(id, (r) => addMessages(r, 'assistant', [text])), [update])

  // ── After the form: Assisa looks into the complaint (features/resolve, features/case) ──
  /** Requests whose conversation happens on this screen (the console, the guest demo, the kiosk's
   *  tablet): only these are looked into here, never a saved one another screen is showing. */
  const own = useRef(new Set<string>())
  /** Looked into already, or being looked into: never started twice (StrictMode, re-renders). */
  const begun = useRef(new Set<string>())
  /** Being looked into now: the kiosk keeps the form in memory until it is finished and saved. */
  const investigating = useRef(new Set<string>())
  const approving = useRef(new Set<string>())
  const [demoAnswers, setDemoAnswers] = useState<Record<string, DemoAnswer>>({})
  const demoRef = useRef(demoAnswers)
  const setDemoAnswer = useCallback<Store['setDemoAnswer']>((id, answer) => {
    demoRef.current = { ...demoRef.current, [id]: answer }
    setDemoAnswers(demoRef.current)
  }, [])

  /** Saved as confirmed: the server looks into its own copy, so it must have this one first. */
  const savedConfirmed = useCallback(async (id: string) => {
    for (let tries = 0; tries < 12 && staffRef.current; tries++) {
      await flushRef.current()
      const s = onServer.current.get(id)
      if (s && s.confirmedVersion !== null && s.confirmedVersion === s.version) return true
      await wait(250)
    }
    return false
  }, [])

  /** Look into it on the server (server/cases.ts), then show each step as it happened, one at a time,
   *  so the customer can follow. The guest demo sends its request (nothing of it is stored). */
  const lookInto = useCallback(
    async (r: AssistedRequest) => {
      investigating.current.add(r.id)
      try {
        const staff = guest ? null : staffRef.current
        if (!guest && !(staff && (await savedConfirmed(r.id)))) throw new Error('Not saved')
        // The confirmed copy it was started from: `latest` may not have caught up yet (it updates after
        // the layout effect that starts this). Staff send only its id; the server reads its own saved copy.
        const steps = await investigateOnServer(staff, r, demoRef.current[r.id])
        if (!steps.length) throw new Error('No steps')
        for (let i = 0; i < steps.length; i++) {
          if (i > 0) await wait(CASE_PACE_MS)
          // Gone from this screen (signed out, wiped, discarded): nothing more to show.
          if (!latest.current.some((x) => x.id === r.id)) break
          const step = steps[i]
          update(r.id, (x) => applyCase(x, step))
        }
      } catch {
        update(r.id, (x) => caseStopped(x))
      } finally {
        investigating.current.delete(r.id)
      }
    },
    [guest, update, savedConfirmed],
  )

  // A complaint confirmed on this screen: Assisa starts looking into it at once. Before the screen is
  // drawn, so staff never see "Send to the bank" flash first. At a real kiosk in a branch, only when
  // a bank's own systems are connected (features/case/investigateHere.ts): with none, the form goes
  // to the staff as it is, and nobody tells a customer their complaint was looked into.
  useLayoutEffect(() => {
    for (const r of requests) {
      if (!own.current.has(r.id) || begun.current.has(r.id) || !investigatesHere(r, { guest, bankConnected: bankConnected() })) continue
      begun.current.add(r.id)
      update(r.id, (x) => startCase(x))
      void lookInto(r)
    }
  }, [requests, update, lookInto, guest])

  /** Approve or decline on the server, as whoever is signed in (the guest demo: "A staff member
   *  (demo)"); one at a time per case. The server writes the decision's audit line; it is merged here. */
  const decide = useCallback(
    async (id: string, decision: 'approve' | 'decline'): Promise<DecisionResult | undefined> => {
      const r = latest.current.find((x) => x.id === id)
      if (!r?.caseFile || r.caseFile.state !== 'approval' || approving.current.has(id)) return undefined
      // Moving money needs a person, and at the kiosk only once the desk has checked the customer's ID.
      if (decision === 'approve' && unverifiedAtKiosk(r)) return { ok: false, refusal: 'id-not-checked', caseFile: r.caseFile }
      const staff = guest ? null : staffRef.current
      if (!guest && !staff) return undefined
      approving.current.add(id)
      try {
        let result: DecisionResult
        let answered = true
        try {
          result = await decideCase(staff, r, decision, demoRef.current[id])
        } catch {
          // No answer: nothing was decided, and trying again is safe.
          answered = false
          result = { ok: false, refusal: 'bank-down' }
        }
        if (result.ok) {
          const { caseFile, audit } = result
          update(id, (x) => applyDecision(x, caseFile, [audit]))
        } else if (result.refusal === 'already-decided' && result.caseFile) {
          // Someone decided first, elsewhere: show it (its audit line comes with the next read).
          const c = result.caseFile
          update(id, (x) => applyDecision(x, c, []))
        } else if (result.refusal === 'bank-down' && answered && decision === 'approve') {
          update(id, (x) => addAudit(x, 'Assisa', 'The refund didn’t go through', 'The bank’s system didn’t answer: safe to try again, it never pays twice'))
        }
        return result
      } finally {
        approving.current.delete(id)
      }
    },
    [guest, update],
  )
  const approveCase = useCallback<Store['approveCase']>((id) => decide(id, 'approve'), [decide])
  const declineCase = useCallback<Store['declineCase']>((id) => decide(id, 'decline'), [decide])

  // Once a staff member has decided (here, on another screen, or by a link), Assisa tells the
  // customer, once: only on the screen the customer is in front of (the one that ran the conversation).
  const decisions = useRef<DecisionsSeen>({ waiting: new Set(), told: new Set() })
  useEffect(() => {
    for (const r of requests) if (own.current.has(r.id) && decisionToTell(r, decisions.current)) update(r.id, (x) => sayDecision(x))
  }, [requests, update])

  // Decided elsewhere: while a case on this screen waits for a decision, ask the server now and then
  // (the console and the kiosk alike). Stops by itself once it is decided or leaves the screen.
  useEffect(() => {
    if (!session || guest) return
    const asking = new Set<string>()
    const timer = window.setInterval(() => {
      const staff = staffRef.current
      if (!staff) return
      for (const r of latest.current) {
        if (!own.current.has(r.id) || r.caseFile?.state !== 'approval' || approving.current.has(r.id) || asking.has(r.id)) continue
        asking.add(r.id)
        void caseNow(staff, r.id)
          .then((now) => {
            const c = now?.caseFile
            if (!now || !c || c.state === 'approval' || staffRef.current !== staff) return
            update(r.id, (x) => (x.caseFile?.state === 'approval' ? applyDecision(x, c, now.audit) : x))
          })
          .catch(() => {})
          .finally(() => asking.delete(r.id))
      }
    }, CASE_POLL_MS)
    return () => window.clearInterval(timer)
  }, [session, guest, update])

  const identity = useCallback<Store['identity']>(
    // A form confirmed at the kiosk: checked at the desk, and the conversation stays as it ended.
    (id, state, ref, profile) =>
      // In the kiosk demo the visitor plays the staff member at the desk.
      update(id, (r) => (r.channel === 'kiosk' && r.phase === 'confirmed' ? deskIdentity(r, state, staffRef.current?.name ?? (guest ? DEMO_APPROVER : r.staffName), ref, profile) : applyIdentity(r, state, ref, profile))),
    [update, guest],
  )

  const reviewName = useCallback<Store['reviewName']>((id) => update(id, (r) => resolveIdentity(r, r.staffName)), [update])

  const readBack = useCallback<Store['readBack']>(
    (id, lead) =>
      update(id, (r) => {
        // The gate: ask for anything still missing or unsure before reading back.
        const form = formOf(r)
        const step = nextStep(r.values, form)
        const turn = step.readback ? readback(r.values, form) : step
        return applyTurn(r, { ...turn, say: lead ? [lead, ...turn.say] : turn.say })
      }),
    [update],
  )

  // Staff filled in what the assistant was asking for: thank the customer and move on.
  const resume = useCallback<Store['resume']>(
    (id) =>
      update(id, (r) => {
        if (r.phase !== 'ask' || !r.asking) return r
        const form = formOf(r)
        const def = field(form, r.asking.key)
        const v = r.values[r.asking.key]
        if (!def || !v?.value || needsCheck(def, v)) return r
        const next = nextStep(r.values, form)
        return applyTurn(r, { ...next, say: [L.staffFilledIn, ...next.say] })
      }),
    [update],
  )

  const startRequest = useCallback((formId?: string, language: Language = 'en') => {
    if (!session) return
    // The complaint form, or one the institution published.
    const form = formById(formId)
    if (form === MISSING_FORM) return
    const id = newRequestId()
    const now = Date.now()
    const blank: AssistedRequest = {
      id,
      workflowId: form.id,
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
      ...(language === 'pcm' ? { language } : {}),
      idempotencyKey: crypto.randomUUID(),
      audit: [{ at: now, actor: session.name, action: 'Request started', detail: `${form.id === 'txn-complaint' ? 'Transaction complaint' : form.name}${language === 'pcm' ? ', in Pidgin' : ''}` }],
    }
    // Greeted in the chosen language.
    own.current.add(id)
    setRequests((all) => [speaking(language, () => applyTurn(blank, opening())), ...all])
    show({ name: 'new', id })
  }, [session, show])

  // ── The kiosk ──
  /** Forms wiped from the kiosk: off the tablet as soon as the server has them. */
  const wiped = useRef(new Set<string>())

  const startKiosk = useCallback<Store['startKiosk']>(({ formId, language, choice, staff, met, filled }) => {
    if (!session) return undefined
    const form = formById(formId)
    if (form === MISSING_FORM) return undefined
    const id = newRequestId()
    const now = Date.now()
    const blank: AssistedRequest = {
      id,
      workflowId: form.id,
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
      // At the desk, the staff member prints it for the customer to sign.
      handoff: 'print',
      ...(language === 'pcm' ? { language } : {}),
      channel: 'kiosk',
      ...(staff ? { assignedTo: staff } : {}),
      idempotencyKey: crypto.randomUUID(),
      audit: [{ at: now, actor: 'Kiosk', action: 'Started at the kiosk', detail: `${form.id === 'txn-complaint' ? 'Transaction complaint' : form.name}${staff ? `, for ${staff}` : ''}${language === 'pcm' ? ', in Pidgin' : ''}` }],
    }
    // The customer already chose the form on the kiosk's screens: Assisa greets them and asks their name.
    // (A form filled in on the form screen has no conversation: it arrives with its answers and its
    // confirmation, and goes on as any confirmed form does.)
    own.current.add(id)
    setRequests((all) => [filled ? confirmedFromScreen(blank, form, filled, choice) : speaking(language, () => applyTurn(blank, kioskStart(choice, form, met))), ...all])
    return id
  }, [session])

  /** The customer finished, or walked away: the form leaves the tablet. A confirmed one goes to the
   *  staff member (it is saved, then removed from the tablet); one left half-filled is deleted, on
   *  the server too, so no stranger's details are kept. */
  const wipe = useCallback<Store['wipe']>(
    (id) => {
      window.speechSynthesis?.cancel()
      const r = latest.current.find((x) => x.id === id)
      if (!r) return
      // The kiosk demo saves nothing: off the screen at once.
      if (guest) return setRequests((all) => all.filter((x) => x.id !== id))
      if (r.status === 'draft' && r.phase !== 'confirmed') {
        setRequests((all) => all.filter((x) => x.id !== id))
        if (onServer.current.has(id)) toDiscard.current.add(id)
        refused.current.delete(id)
      } else wiped.current.add(id)
      void flush()
    },
    [flush, guest],
  )
  // After each save: what was wiped and is now on the server leaves the tablet's memory. One Assisa is
  // still looking into stays (hidden) until she has finished and that is saved too.
  useEffect(() => {
    if (!kiosk || saving.state !== 'saved' || !wiped.current.size) return
    const gone = [...wiped.current].filter((id) => {
      const r = latest.current.find((x) => x.id === id)
      if (r && investigating.current.has(id)) return false
      return !r || JSON.stringify(savedForm(r)) === JSON.stringify(onServer.current.get(id))
    })
    if (!gone.length) return
    gone.forEach((id) => {
      wiped.current.delete(id)
      onServer.current.delete(id)
    })
    setRequests((all) => all.filter((x) => !gone.includes(x.id)))
  }, [kiosk, saving])

  // ── The desk ──
  const take = useCallback<Store['take']>((id) => update(id, (r) => takeOver(r, staffRef.current?.name ?? '')), [update])

  const setDuty = useCallback<Store['setDuty']>((on) => {
    const staff = staffRef.current
    if (!staff) return
    setDutyState(on) // at once; put back if the server didn't take it
    void sendDuty(staff, on).then((now) => {
      if (staffRef.current === staff) setDutyState(now ?? !on)
    })
  }, [])

  /** What others saved meanwhile (forms finished at the kiosk): requests with changes not saved yet
   *  on this screen stay as they are; the rest are brought up to date, new ones added, and those no
   *  longer on the server (a draft discarded at the kiosk) removed. */
  const refresh = useCallback(async (): Promise<boolean> => {
    const staff = staffRef.current
    if (!staff || guest || kiosk || !loaded.current || running.current) return false
    const before = saves.current
    let got: Awaited<ReturnType<typeof loadRequests>>
    try {
      // As many as are on this screen (a page at least, 500 at most), so what is shown stays current.
      got = await loadRequests(staff, { limit: Math.min(MAX_LIST, Math.max(PAGE, onServer.current.size)) })
    } catch {
      return false
    }
    // Signed out, or saved meanwhile: this answer may be out of date (the next one won't be).
    if (staffRef.current !== staff || running.current || saves.current !== before) return false
    storage.current = got.storage
    const here = latest.current
    // Until older pages are asked for, the newest page says where they start.
    if (!pagedOlder.current) {
      olderFrom.current = got.next
      setOlder((o) => (o.more === !!got.next ? o : { ...o, more: !!got.next }))
    }
    // A request missing from the page is gone from the server, if the page would have held it.
    const merged = mergeSaved(here, got.requests, onServer.current, goneFrom(got), toDiscard.current, investigating.current)
    // Only if nothing changed on this screen meanwhile (then the next refresh brings it). What the
    // server has moves with what is shown, so nothing is sent back to it that it didn't change.
    setRequests((all) => {
      if (all !== here) return all
      onServer.current = merged.saved
      // A draft that came back with no conversation shows its step again (the open question or the read-back).
      return merged.requests.map(reopened)
    })
    return true
  }, [guest, kiosk])

  /** The next page of older requests, added below the ones on screen. If it can't be read, the
   *  button stays, to try again. */
  const showOlder = useCallback<Store['showOlder']>(async () => {
    const staff = staffRef.current
    const from = olderFrom.current
    if (!staff || !from || loadingOlder.current || guest || kiosk) return
    loadingOlder.current = true
    setOlder({ more: true, loading: true })
    try {
      const got = await loadRequests(staff, { from })
      if (staffRef.current !== staff) return
      pagedOlder.current = true
      olderFrom.current = got.next
      const have = new Set(latest.current.map((r) => r.id))
      const fresh = got.requests.filter((r) => !have.has(r.id) && !toDiscard.current.has(r.id))
      for (const r of fresh) onServer.current.set(r.id, savedForm(r))
      setRequests((here) => {
        const ids = new Set(here.map((r) => r.id))
        const add = fresh.filter((r) => !ids.has(r.id)).map(reopened)
        return add.length ? [...here, ...add] : here
      })
      setSaving((s) => ({ ...s, savedIds: new Set(onServer.current.keys()), confirmedIds: confirmedOn(onServer.current) }))
    } catch {
      // Not read: nothing changes, and the button is still there.
    } finally {
      loadingOlder.current = false
      if (staffRef.current === staff) setOlder({ more: !!olderFrom.current, loading: false })
    }
  }, [guest, kiosk])

  // A guest: guest headers and caps on every paid request. The kiosk demo starts each conversation
  // itself (startKiosk), like a real kiosk.
  useEffect(() => {
    if (!guest) return
    setGuest(true)
    if (!kiosk && requests.length === 0) startRequest()
  }, [guest, kiosk, requests.length, startRequest])

  const discard = useCallback(
    (id: string) => {
      window.speechSynthesis?.cancel()
      const draft = latest.current.find((r) => r.id === id && r.status === 'draft')
      setRequests((all) => all.filter((r) => r.id !== id || r.status !== 'draft'))
      show({ name: 'dashboard' }, 'replace') // the draft is gone: not a page to go back to
      // Saved already: removed on the server too (its history stays there).
      if (draft && onServer.current.has(id)) {
        toDiscard.current.add(id)
        refused.current.delete(id)
        void flush()
      }
    },
    [flush, show],
  )

  const erase = useCallback<Store['erase']>(
    async (id) => {
      const staff = staffRef.current
      if (!staff) return 'Sign in first'
      try {
        await eraseRequest(staff, id)
      } catch (e) {
        return e instanceof SaveError && e.status ? e.message : 'No connection. Nothing was deleted.'
      }
      // Gone from the server: gone from this screen too, and nothing of it is sent back.
      window.speechSynthesis?.cancel()
      onServer.current.delete(id)
      refused.current.delete(id)
      setRequests((all) => all.filter((r) => r.id !== id))
      show({ name: 'requests' }, 'replace') // its page is not one to go back to
      return undefined
    },
    [show],
  )

  // Staff only see their own branch; managers see every branch (PRD v1.2 §11, organisation/branch scoping).
  const scoped = useMemo(() => visibleRequests(requests, session), [requests, session])
  // The institution's forms: a change re-draws every screen, so a request on a form loaded late shows it.
  const forms = useForms().records

  const value = useMemo<Store>(
    () => ({ session, signIn, signOut, notice, reconnecting, requests: scoped, forms, view, go, startRequest, startKiosk, wipe, patch, setValue, converse, say, identity, reviewName, readBack, resume, discard, erase, remaining, saving, retrySave, refresh, older, showOlder, take, duty, setDuty, approveCase, declineCase, demoAnswers, setDemoAnswer }),
    [session, signIn, signOut, notice, reconnecting, scoped, forms, view, go, startRequest, startKiosk, wipe, patch, setValue, converse, say, identity, reviewName, readBack, resume, discard, erase, remaining, saving, retrySave, refresh, older, showOlder, take, duty, setDuty, approveCase, declineCase, demoAnswers, setDemoAnswer],
  )
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}
