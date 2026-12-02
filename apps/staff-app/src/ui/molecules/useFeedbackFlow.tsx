import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import type { DemoFacts } from '../../features/guest/feedback'
import { linesFor, type Language } from '../../features/language/lines'
import { FeedbackDialog } from '../organisms/DemoEnd'
import DemoFeedback from './DemoFeedback'

/** How long the reference is on its own before the feedback opens by itself. */
export const AUTO_FEEDBACK_MS = 2000

/**
 * The feedback at the end of a form on the form screen. It opens by itself a moment after the ending
 * appears (so the reference is seen first), once per demo: never again after it was sent or closed.
 * "Give feedback" stays for anyone who skipped. Without `facts` nothing is asked.
 */
export function useFeedbackFlow({ facts, lang, active = true }: { facts?: DemoFacts; lang: Language; active?: boolean }): {
  sent: boolean
  /** Opens the pop-up now (the "Give feedback" button). */
  openNow: () => void
  /** The pop-up, when it is open. */
  dialog: ReactNode
} {
  const [open, setOpen] = useState(false)
  const [sent, setSent] = useState(false)
  // The pop-up has been opened, by itself or by the visitor: it does not open by itself again.
  const offered = useRef(false)

  useEffect(() => {
    if (!facts || !active || offered.current || sent) return
    const timer = window.setTimeout(() => {
      offered.current = true
      setOpen(true)
    }, AUTO_FEEDBACK_MS)
    return () => window.clearTimeout(timer)
  }, [facts, active, sent])

  const openNow = useCallback(() => {
    offered.current = true
    setOpen(true)
  }, [])
  const close = useCallback(() => setOpen(false), [])
  const T = linesFor(lang)

  const dialog =
    facts && open ? (
      <FeedbackDialog sent={sent} onClose={close} lead={T.demoFeedbackMatters} skipLabel={T.demoFeedbackSkip}>
        <DemoFeedback demo={facts} sent={sent} onSent={() => setSent(true)} />
      </FeedbackDialog>
    ) : null

  return { sent, openNow, dialog }
}
