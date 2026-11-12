// The kiosk's two designs, tried with real customers: A (step by step) and B (one conversation).
// Each new customer gets the other design from the last one (A, B, A, B…), unless staff pin one for
// the session. And for each customer, a few counts and times (server/kioskStats.ts): which design,
// the language, speak or type, how far they got, finished or walked away (and where), the seconds
// from start to reference, and one tap: "How easy was this?". Never anything they said or typed.

import { useEffect, useMemo, useRef } from 'react'
import type { AssistedRequest } from '../../types'
import { guestHeaders, isGuest } from '../guest/guest'
import type { Language } from '../language/lines'

export type Design = 'A' | 'B'
/** Staff's choice when starting the kiosk: take turns, or always the one design. */
export type DesignPin = 'alternate' | Design

const LAST = 'assisa:kiosk:last-design'

/** Which design the next customer gets. The last customer's design is kept in memory, and in the
 *  tablet's storage so a reload keeps taking turns (storage can be missing or refuse: then memory only). */
export function designSwitch(storage: () => Storage | undefined) {
  let last: Design | undefined
  const stored = (): Design | undefined => {
    try {
      const v = storage()?.getItem(LAST)
      return v === 'A' || v === 'B' ? v : undefined
    } catch {
      return undefined
    }
  }
  return {
    /** The pinned design, or the other one from the last customer's (A first). */
    next(pin: DesignPin): Design {
      if (pin !== 'alternate') return pin
      return (last ?? stored()) === 'A' ? 'B' : 'A'
    },
    /** A customer started on this design. */
    used(design: Design) {
      last = design
      try {
        storage()?.setItem(LAST, design)
      } catch {
        // Memory only.
      }
    },
  }
}

export const designs = designSwitch(() => (typeof window === 'undefined' ? undefined : window.localStorage))

/** The steps, in order, the same for both designs: choosing the form (and seeing it), the
 *  conversation, the read-back ("check"), who is attending to them, the reference. The language is
 *  the welcome's one tap, so a visit starts on the form. With only one form, or one staff member on
 *  duty, that step is skipped (in both designs). */
export const VISIT_STEPS = ['form', 'chat', 'check', 'staff', 'finish'] as const
export type VisitStep = (typeof VISIT_STEPS)[number]
export type Ending = 'finished' | 'away' | 'over' | 'left'
export type Rating = 'easy' | 'okay' | 'hard'
/** The answers to "How easy was this?", in the order they show (and are said). */
export const RATINGS: readonly Rating[] = ['easy', 'okay', 'hard']
export type How = 'speak' | 'type'

/** In the conversation, the read-back counts as its own step. */
export const stepOf = (step: string, request?: AssistedRequest): VisitStep | 'welcome' => {
  if (step === 'chat' && request && ['readback', 'correct', 'confirmed'].includes(request.phase)) return 'check'
  // Design A's preview of the form is part of choosing the form.
  if (step === 'preview') return 'form'
  return (VISIT_STEPS as readonly string[]).includes(step) ? (step as VisitStep) : 'welcome'
}
/** Speak or type: how the conversation started (speaking, unless the tablet can't listen). */
export const howOf = (request?: AssistedRequest): How | undefined =>
  request?.notice?.choice === 'voice-or-text' ? 'speak' : request?.notice?.choice === 'text-touch' ? 'type' : undefined

/** Send one event to the server. It never holds up the kiosk, and is sent even as the page closes.
 *  The kiosk demo ("Try the demo") is never counted: its visits would mix with the branch's. */
export function sendEvent(event: Record<string, string | number>) {
  if (isGuest()) return
  void fetch('/api/kiosk/event', {
    method: 'POST',
    headers: { ...guestHeaders(), 'Content-Type': 'application/json' },
    body: JSON.stringify(event),
    keepalive: true,
  }).catch(() => {})
}

/** A random id for one visit (nothing personal). */
const visitId = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `visit-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`)

export type Visit = ReturnType<typeof newVisit>

/** One customer's visit, from tapping to start. */
export function newVisit(design: Design, send: typeof sendEvent = sendEvent, now: () => number = Date.now) {
  const id = visitId()
  const started = now()
  let at: VisitStep = 'form'
  let furthest: VisitStep = 'form'
  let lang: Language | undefined
  let how: How | undefined
  let ended = false
  let rated = false
  send({ kind: 'start', visit: id, design })
  return {
    /** The customer is on this step now (they may go back). */
    reach(step: VisitStep, facts: { lang?: Language; how?: How } = {}) {
      at = step
      if (VISIT_STEPS.indexOf(step) > VISIT_STEPS.indexOf(furthest)) furthest = step
      if (facts.lang) lang = facts.lang
      if (facts.how) how = facts.how
    },
    /** Finished, walked away, started over, or staff left the kiosk. Once. */
    end(outcome: Ending) {
      if (ended) return
      ended = true
      send({
        kind: 'end',
        visit: id,
        design,
        outcome,
        at,
        furthest,
        ...(lang && { lang }),
        ...(how && { how }),
        ...(outcome === 'finished' && { seconds: Math.max(0, Math.round((now() - started) / 1000)) }),
      })
    },
    /** "How easy was this?" Once. */
    rate(rating: Rating) {
      if (rated) return
      rated = true
      send({ kind: 'rating', visit: id, design, rating })
    },
    get ended() {
      return ended
    },
  }
}

/**
 * One design's screen, measured: a visit starts when the customer leaves the welcome, follows the
 * steps they reach, and ends at the reference ("finished"), back at the welcome ("over"), or when
 * the screen closes or the page is left ("left"). Walking away is ended by the design itself
 * (`end('away')`), as it wipes. The language is the first tap's; speak or type from the conversation.
 */
export function useVisit(design: Design, step: VisitStep | 'welcome', facts: { lang?: Language; how?: How }) {
  const visit = useRef<Visit | null>(null)
  const { lang, how } = facts
  useEffect(() => {
    if (step === 'welcome') {
      visit.current?.end('over')
      visit.current = null
      return
    }
    if (!visit.current) {
      visit.current = newVisit(design)
      designs.used(design)
    }
    visit.current.reach(step, { lang, how })
    if (step === 'finish') visit.current.end('finished')
  }, [design, step, lang, how])
  useEffect(() => {
    const leave = () => visit.current?.end('left')
    window.addEventListener('pagehide', leave)
    return () => {
      window.removeEventListener('pagehide', leave)
      leave()
    }
  }, [])
  return useMemo(
    () => ({
      end: (outcome: Ending) => visit.current?.end(outcome),
      rate: (rating: Rating) => visit.current?.rate(rating),
    }),
    [],
  )
}
