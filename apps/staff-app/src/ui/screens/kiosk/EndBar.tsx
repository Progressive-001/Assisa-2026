// The demo's end bar: the result, and feedback one tap away.
import { linesFor, type Language } from '../../../features/language/lines'
import { Icon } from './icons'
import { Svg } from './Svg'

/** The demo is over: the result, and feedback, one tap away. */
export function EndBar({ lang, feedbackSent, onResult, onFeedback }: { lang: Language; feedbackSent: boolean; onResult: () => void; onFeedback: () => void }) {
  const T = linesFor(lang)
  return (
    <div className="kd-endbar" role="region" aria-label={T.demoFinished}>
      <span className="kd-end-tick" aria-hidden="true">
        <Svg>{Icon.tick}</Svg>
      </span>
      <b>{T.demoFinished}</b>
      <span className="kd-ho-actions">
        <button type="button" className="kd-go" onClick={onResult}>
          {T.demoSeeResult}
          <Svg>{Icon.arrow}</Svg>
        </button>
        {!feedbackSent && <button type="button" className="kd-skip" onClick={onFeedback}>Give feedback</button>}
      </span>
    </div>
  )
}
