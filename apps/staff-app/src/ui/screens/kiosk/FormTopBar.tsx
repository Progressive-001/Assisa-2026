// The bar above the form screen at /try: the welcome's own bar (the same classes, so it is the same pixels),
// without the language switch. The bank's name, who is speaking for it, how many demos are left, and Exit.
// A tablet or a phone also keeps its language button in the bar (the design's TabletFill and PhoneFill): the one the
// welcome has, showing the language on the form and changing it.
import { exitUrl } from '../../../features/guest/site'
import { linesFor, type Language } from '../../../features/language/lines'
import { DemoClock } from './DemoClock'
import { LangPick } from './PeekWelcome'

export function FormTopBar({ demosLeft, language, onLanguageChange }: { demosLeft: number; language?: Language; onLanguageChange?: (language: Language) => void }) {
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
        {language && onLanguageChange && (
          <div className="kp-langslot is-step">
            <LangPick value={language} onChange={onLanguageChange} soon={linesFor(language).kioskSoon} />
          </div>
        )}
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
