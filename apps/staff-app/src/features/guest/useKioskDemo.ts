import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useStore } from '../../app/store'
import { formOf, isComplaint } from '../../data/forms'
import { linesFor } from '../language/lines'
import { opaqueRef } from '../request/fields'
import type { AssistedRequest } from '../../types'
import { setGuestDemo } from './guest'
import { demosBackAt, noteSpent, spentDemos, spentElsewhere, watchSpent, type Spent } from './spent'
import { DEMO_STEPS, demoLimits, demoStepOf, newDemoId, noteStep, type DemoLimits } from './kioskDemo'

// The demo's own bookkeeping beside the kiosk: its random id (sent with its paid requests, for the
// cost per conversation), the step counts, the clock and message limits (`limits`: a longer form of
// the bank's own gets enough for its questions), and Assisa's line that the bank she checks is a
// pretend one. Off (`on` false) at a real kiosk.
export function useKioskDemo(request: AssistedRequest | undefined, on: boolean, limits?: DemoLimits) {
  const { say, identity } = useStore()
  const [demo] = useState(newDemoId)
  useEffect(() => {
    if (!on) return
    setGuestDemo(demo)
    return () => setGuestDemo('')
  }, [on, demo])

  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!on) return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [on])

  // Each step once per demo, as it's reached.
  const counted = useRef(-1)
  const reached = on && request ? demoStepOf(request.phase) : -1
  useEffect(() => {
    for (let s = counted.current + 1; s <= reached; s++) noteStep(demo, DEMO_STEPS[s])
    counted.current = Math.max(counted.current, reached)
  }, [reached, demo])

  // Confirmed: say once that the bank she checks is a pretend one, before her case card (the store
  // starts it in the same moment, after this). On one of the bank's own forms she checks nothing:
  // only that nothing is kept.
  const id = request?.id
  const phase = request?.phase
  const language = request?.language
  const complaint = !request || isComplaint(formOf(request))
  const told = useRef(false)
  useLayoutEffect(() => {
    if (!on || phase !== 'confirmed' || !id || told.current) return
    told.current = true
    say(id, complaint ? linesFor(language).demoNotice : linesFor(language).demoNoticeForm)
  }, [on, phase, id, say, language, complaint])

  // A conversation that stops for the bank's ID check mid-way (not the kiosk's way): checked after a moment.
  useEffect(() => {
    if (!on || phase !== 'identity' || !id) return
    const t = window.setTimeout(() => identity(id, 'verified', opaqueRef()), 1800)
    return () => window.clearTimeout(t)
  }, [on, phase, id, identity])

  // What earlier visits spent, and this one's spend noted as it happens, so the pill tells the truth
  // across a reload — not just while this conversation is on screen.
  //
  // `before` is what was already spent when this conversation began. Each answer here is counted
  // once: from the conversation while it is on screen, and noted (as `before` + the answers so far)
  // for the visits after it. What is remembered includes this conversation's answers as soon as they
  // are noted, so it is never added to them again (`spentElsewhere`).
  const [remembered, setRemembered] = useState<Spent>(() => (on ? spentDemos() : NOTHING_SPENT))
  const before = useRef(remembered.messages)
  useEffect(() => (on ? watchSpent(() => setRemembered(spentDemos())) : undefined), [on])
  // The hour is up while the page is open: the demos are back, without a reload.
  const backAt = demosBackAt(remembered)
  useEffect(() => {
    if (!on || !backAt || now < backAt) return
    const fresh = spentDemos(now)
    if (!fresh.messages) before.current = 0
    setRemembered(fresh)
  }, [on, backAt, now])

  const sentHere = request?.chat.filter((m) => m.from === 'customer').length ?? 0
  const limitsOut = demoLimits(request, now, limits, spentElsewhere(before.current, remembered.messages, sentHere))
  useEffect(() => {
    if (!on || sentHere === 0) return
    noteSpent(before.current + sentHere)
  }, [on, sentHere])

  /** `backAt`: when the demos already spent are put back (0 when nothing is spent). */
  return { now, ...limitsOut, backAt }
}

const NOTHING_SPENT: Spent = { messages: 0, at: 0 }
