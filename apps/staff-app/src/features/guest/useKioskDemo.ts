import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useStore } from '../../app/store'
import { formOf, isComplaint } from '../../data/forms'
import { linesFor } from '../language/lines'
import { opaqueRef } from '../request/fields'
import type { AssistedRequest } from '../../types'
import { setGuestDemo } from './guest'
import { demosBackAt, demosLeft, spentDemos, watchSpent, type Spent } from './spent'
import { DEMO_STEPS, demoLimits, demoStepOf, newDemoId, noteStep, type DemoLimits } from './kioskDemo'

// The demo's own bookkeeping beside the kiosk: its random id (sent with its paid requests, for the
// cost per conversation), the step counts, the clock and message limits (`limits`: a longer form of
// the bank's own gets enough for its questions), and Assisa's line that the bank she checks is a
// pretend one. Off (`on` false) at a real kiosk. `spends` false: the website's walkthrough, which
// plays the demo by itself and is no visitor's demo, so it is not stopped by what was spent.
export function useKioskDemo(request: AssistedRequest | undefined, on: boolean, limits?: DemoLimits, spends = true) {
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

  // What earlier visits spent, so the pill tells the truth across a reload. One demo is one form
  // started, noted by KioskDemo when the form is handed to the form screen (features/guest/spent.ts);
  // nothing is spent here, and nothing here ever stops a form that is under way.
  //
  // What is remembered is read as of now (the clock above ticks every second), so when the hour is
  // up while the page is open the demos are back without a reload.
  const [, redraw] = useState(0)
  useEffect(() => (on ? watchSpent(() => redraw((n) => n + 1)) : undefined), [on])
  const counts = on && spends
  const remembered: Spent = counts ? spentDemos(now) : NOTHING_SPENT
  const limitsOut = demoLimits(request, now, limits)

  /** `demosLeft`: of two. `backAt`: when the demos already spent are put back (0 when nothing is spent). */
  return { now, ...limitsOut, demosLeft: demosLeft(remembered), backAt: demosBackAt(remembered) }
}

const NOTHING_SPENT: Spent = { demos: 0, at: 0 }
