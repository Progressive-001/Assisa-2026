// The "are you still there" screen, shown when a customer walks away.
import { useRef } from 'react'
import { linesFor, type Language } from '../../../features/language/lines'
import { WIPE_AFTER_S } from '../../../features/kiosk/kiosk'
import { useDialogFocus } from '../../../lib/dialogFocus'
import { Dial } from './Dial'
import { useCountdown } from './hooks'

/** The customer stopped: everything is already hidden. Wiped unless they answer. It takes the keyboard
 *  when it appears ("I'm still here"), so Enter or Space answers it. */
export function Away({ lang, onStay, onWipe }: { lang: Language; onStay: () => void; onWipe: () => void }) {
  const T = linesFor(lang)
  const left = useCountdown(WIPE_AFTER_S, onWipe)
  const box = useRef<HTMLDivElement>(null)
  useDialogFocus(box)
  return (
    <div className="kb-away" role="alertdialog" aria-labelledby="kb-away-title" ref={box}>
      <div className="kb-away-box">
        <Dial left={left} total={WIPE_AFTER_S} big />
        <h1 id="kb-away-title">{T.kioskAway}</h1>
        <p>{T.kioskAwaySub}</p>
        <button type="button" className="kb-still" onClick={onStay}>{T.kioskStillHere}</button>
        <p className="kb-small" aria-live="polite">{T.kioskWiping({ seconds: left })}</p>
      </div>
    </div>
  )
}
