import { createContext, useCallback, useState } from 'react'
import type { DecisionRefusal, DecisionResult } from '../../features/case/casesApi'

// Neither decision can be taken back, so each asks once more before anything is sent: "Approve
// ₦250,000?" (it moves money), and "Handle it yourself?" (it drops the refund Assisa prepared, and
// the customer is told a person is handling it). A refusal stays in words until the next try.

export type Flow =
  | { step: 'idle' }
  | { step: 'confirm'; decision: 'approve' | 'decline' }
  | { step: 'busy'; decision: 'approve' | 'decline' }
  | { step: 'refused'; refusal: DecisionRefusal }
  | { step: 'done'; decision: 'approve' | 'decline' }

export type Press = 'approve' | 'yes' | 'cancel' | 'decline'

export type Decide = {
  approve: () => Promise<DecisionResult | undefined>
  decline: () => Promise<DecisionResult | undefined> | void
}

/** What a decision's answer leaves on screen. Nothing to say (the store already shows it): back to
 *  the buttons. No answer at all: the bank's side didn't answer, safe to try again. */
export function settled(decision: 'approve' | 'decline', result: DecisionResult | undefined | void): Flow {
  if (!result) return { step: 'idle' }
  return result.ok ? { step: 'done', decision } : { step: 'refused', refusal: result.refusal }
}

/** One press of a decision button: the next step on screen, then the decision's answer. */
export async function press(flow: Flow, button: Press, run: Decide, set: (f: Flow) => void): Promise<void> {
  if (flow.step === 'busy' || flow.step === 'done') return
  if (button === 'cancel') return set({ step: 'idle' })
  if (button === 'approve' || button === 'decline') return set({ step: 'confirm', decision: button })
  // "Yes" counts only as the answer to the question on screen.
  if (flow.step !== 'confirm') return
  const decision = flow.decision
  set({ step: 'busy', decision })
  try {
    set(settled(decision, await (decision === 'approve' ? run.approve() : run.decline())))
  } catch {
    set({ step: 'refused', refusal: 'bank-down' })
  }
}

/** The flow as React state. */
export function useDecision(run: Decide): [Flow, (button: Press) => void] {
  const [flow, setFlow] = useState<Flow>({ step: 'idle' })
  const go = useCallback((button: Press) => void press(flow, button, run, setFlow), [flow, run])
  return [flow, go]
}

/** True inside a page that pins the decision bar at its top: the case panel further down then
 *  doesn't show the same buttons again. */
export const PinnedDecision = createContext(false)
