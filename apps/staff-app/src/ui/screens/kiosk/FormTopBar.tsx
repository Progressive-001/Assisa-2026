// The bar above the form screen at /try: the welcome's own bar (the same classes, so it is the same pixels),
// without the language switch. The bank's name, who is speaking for it, how many demos are left, and Exit.
import { exitUrl } from '../../../features/guest/site'
import { DemoClock } from './DemoClock'

export function FormTopBar({ demosLeft }: { demosLeft: number }) {
  return (
    <div className="kiosk kb is-demo is-peek kf-top">
      <header className="kiosk-bar kb-bar">
        <span className="kb-brand">
          <span className="kiosk-mark" aria-hidden="true">A</span>
          <span className="kiosk-bank">
            <b>Sandbox Bank</b>
            <small>Demo. Assisa helps you fill the form</small>
          </span>
        </span>
        <DemoClock demosLeft={demosLeft} plain />
        <span className="kb-right">
          <a className="kb-tool kd-exit" href={exitUrl()} aria-label="Leave the demo">
            <span>Exit</span>
          </a>
        </span>
      </header>
    </div>
  )
}
