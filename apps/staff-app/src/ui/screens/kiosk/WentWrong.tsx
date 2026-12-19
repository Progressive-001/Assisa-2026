// What the kiosk and the demo show in place of the form screen when it fails: a way back, never a blank page.
import { useRef } from 'react'
import { linesFor, type Language } from '../../../features/language/lines'
import { useDialogFocus } from '../../../lib/dialogFocus'

/** `reload`: the form's code could not be loaded, so going back would fail again; the button reloads the page. */
export function WentWrong({ lang, reload, onBack }: { lang: Language; reload: boolean; onBack: () => void }) {
  const T = linesFor(lang)
  const box = useRef<HTMLDivElement>(null)
  useDialogFocus(box)
  return (
    <div className="kb-away" role="alert" ref={box}>
      <div className="kb-away-box">
        <h1>{T.wentWrong}</h1>
        <p>{T.wentWrongSub}</p>
        <button type="button" className="kb-still" onClick={onBack}>{reload ? T.wentWrongReload : T.wentWrongBack}</button>
      </div>
    </div>
  )
}
