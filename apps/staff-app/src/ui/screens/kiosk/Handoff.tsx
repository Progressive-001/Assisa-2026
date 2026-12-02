// The demo's "now see what the bank sees" bar, and the count that turns the screen by itself.
import { linesFor, type Language } from '../../../features/language/lines'
import { useCountdown } from './hooks'
import { Dial } from './Dial'
import { Icon } from './icons'
import { Svg } from './Svg'

/** The demo turns to the bank's side by itself after this long, once a refund waits for a person. */
const TURN_S = 14

/** The case is ready: "Now see what the bank sees". A refund waiting for a person turns by itself. */
export function Handoff({ lang, need, again, speaking, onGo, onFinish }: { lang: Language; need: 'approve' | 'case' | 'form'; again: boolean; /** She is still telling them how it went. */ speaking: boolean; onGo: () => void; onFinish: () => void }) {
  const T = linesFor(lang)
  // A person reads that line and takes in whose turn it is now: it was 8 seconds, which a slower
  // reader barely got through before the screen changed under them. 14 gives time to read it twice.
  const auto = need === 'approve' && !again
  return (
    <div className={`kd-handoff is-${need}`} role="region" aria-label={T.demoToBank}>
      <span className="kd-ho-mark" aria-hidden="true">
        <Svg>{Icon.desk}</Svg>
      </span>
      {/* One line of what is waiting, then the one button (its name says where it goes). */}
      <span className="kd-ho-text">{need === 'approve' ? T.demoToBankWaiting : need === 'case' ? T.demoToBankAlone : T.demoToBankForm}</span>
      <span className="kd-ho-actions">
        <button type="button" className="kd-go" onClick={onGo}>
          {again ? T.demoBackToBank : T.demoToBankGo}
          <Svg>{Icon.arrow}</Svg>
        </button>
        {/* The count to the bank's side starts when she has finished speaking, never under her. */}
        {auto ? !speaking && <Turning lang={lang} onEnd={onGo} /> : need !== 'approve' && (
          <button type="button" className="kd-skip" onClick={onFinish}>{T.demoFinishNow}</button>
        )}
      </span>
    </div>
  )
}

function Turning({ lang, onEnd }: { lang: Language; onEnd: () => void }) {
  const left = useCountdown(TURN_S, onEnd)
  return (
    <span className="kd-turning" aria-live="off">
      <Dial left={left} total={TURN_S} />
      {linesFor(lang).demoTurning({ seconds: left })}
    </span>
  )
}
