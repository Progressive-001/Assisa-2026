import { useState } from 'react'
import { createPortal } from 'react-dom'
import { bankConnected } from '../../features/bank/connected'
import { isComplaint, formById } from '../../data/forms'
import { bankNeed } from '../../features/guest/kioskDemo'
import type { DemoFacts } from '../../features/guest/feedback'
import { closingFor } from '../../features/guest/formFirstEnd'
import { linesFor, type Language } from '../../features/language/lines'
import type { AssistedRequest } from '../../types'
import DemoFeedback from '../molecules/DemoFeedback'
import DemoBankView from '../organisms/DemoBankView'
import { FeedbackDialog } from '../organisms/DemoEnd'
import PrintSheet from '../organisms/PrintSheet'
import { Finish } from './KioskB'

// The end of a form filled in on the form screen, in "Try the demo": what the customer sees, as the
// kiosk always showed it (their reference or ticket, the one closing line, the desk only when their ID
// is needed), a printed copy of the form, and the way to the bank's side, where the visitor is the
// staff member and sees the filled form, the boxes the customer corrected and when they confirmed.
// "Demo complete" marks the end, and "Give feedback" (also once back from the bank's side) opens the
// three questions; what goes with them is only `facts`: counts and the situation chosen, never a word
// the visitor said or typed. It is plainly a made-up bank, and says so. "Done" returns to the welcome.
export default function DemoFormEnd({ request, lang, facts, onDone }: { request: AssistedRequest; lang: Language; /** How the demo went, in counts. Without it no feedback is asked. */ facts?: DemoFacts; onDone: () => void }) {
  const T = linesFor(lang)
  const [side, setSide] = useState<'customer' | 'bank'>('customer')
  const [feedbackOpen, setFeedbackOpen] = useState(false)
  const [feedbackSent, setFeedbackSent] = useState(false)
  const current = closingFor(request, lang, bankConnected())
  // One calm line while Assisa is looking into it, then the final line once: once it is final it is
  // kept, so what the customer reads never flips.
  const [final, setFinal] = useState<ReturnType<typeof closingFor>>()
  if (current.settled && !final) setFinal(current)
  const ending = final ?? current
  // What the bank's side is for: Assisa's case (once she has finished looking into it), or the form to print.
  const need = bankNeed(request)
  const form = formById(request.workflowId)

  if (side === 'bank' && need) {
    return (
      <div className="kiosk kb is-demo">
        <main className="kiosk-view kb-view">
          <DemoBankView request={request} need={need} formName={isComplaint(form) ? undefined : form.name} onBack={() => setSide('customer')} />
        </main>
      </div>
    )
  }

  return (
    <div className="kiosk kb is-demo">
      <header className="kiosk-bar kb-bar">
        <span className="kb-brand">
          <span className="kiosk-mark" aria-hidden="true">A</span>
          <span className="kiosk-bank">
            <b>Sandbox Bank</b>
            <small>{T.demoMadeUpBank}</small>
          </span>
        </span>
        <span className="kd-complete" role="status">Demo complete</span>
      </header>
      <main className="kiosk-view kb-view">
        <Finish
          request={request}
          looked={ending.looked}
          canGo={ending.canGo}
          lang={lang}
          line={ending.line}
          idNote={ending.idNote}
          noDeskTrip
          pending={!ending.settled}
          onDone={onDone}
          extra={
            <>
              <button type="button" className="kb-more" onClick={() => window.print()}>{T.demoPrintCopy}</button>
              <button type="button" className="kb-more" disabled={!need} onClick={() => setSide('bank')}>{T.demoToBankGo}</button>
              {facts && !feedbackSent && <button type="button" className="kb-more" onClick={() => setFeedbackOpen(true)}>Give feedback</button>}
              {facts && feedbackSent && <span className="kd-thanked" role="status"><span aria-hidden="true">✓</span> Thank you</span>}
            </>
          }
        />
      </main>
      {facts && feedbackOpen && (
        <FeedbackDialog sent={feedbackSent} onClose={() => setFeedbackOpen(false)}>
          <DemoFeedback demo={facts} sent={feedbackSent} onSent={() => setFeedbackSent(true)} />
        </FeedbackDialog>
      )}
      {/* What "Print a copy" prints: the filled form, attached straight to <body>. */}
      {typeof document !== 'undefined' && createPortal(<div className="print-root"><PrintSheet request={request} /></div>, document.body)}
    </div>
  )
}
