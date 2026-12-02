import type { DemoFacts } from '../../features/guest/feedback'
import { linesFor, type Language } from '../../features/language/lines'
import { useFeedbackFlow } from './useFeedbackFlow'

/** The end of a form that made no request (the drawn example): "Demo complete" and the feedback, over
 *  the form screen, which already says nothing was sent. */
export default function DemoEndedNote({ facts, lang }: { facts: DemoFacts; lang: Language }) {
  const T = linesFor(lang)
  const feedback = useFeedbackFlow({ facts, lang })
  return (
    <>
      <div className="kd-ended">
        <span className="kd-complete" role="status">{T.demoComplete}</span>
        {!feedback.sent && <button type="button" className="kb-more" onClick={feedback.openNow}>Give feedback</button>}
        {feedback.sent && <span className="kd-thanked" role="status"><span aria-hidden="true">✓</span> Thank you</span>}
      </div>
      {feedback.dialog}
    </>
  )
}
