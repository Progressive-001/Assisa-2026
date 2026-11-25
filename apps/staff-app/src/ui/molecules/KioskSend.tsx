import { linesFor, type Language } from '../../features/language/lines'

// Under the kiosk's conversation once the customer has confirmed, in place of the typing box: the
// form is on its way to the staff, or it could not be sent (features/kiosk/sent.ts). Nothing here
// says "ready": that is the next screen, shown only once the server has the form.

/** On its way: one calm line, nothing to do. */
export function KioskSending({ lang }: { lang: Language }) {
  return (
    <p className="kb-sending" role="status">
      <i aria-hidden="true" />
      {linesFor(lang).kioskSending}
    </p>
  )
}

/** It could not be sent: said plainly, with two ways on. Their answers stay where they are. */
export function KioskUnsent({ lang, trying, onRetry, onStaff }: {
  lang: Language
  /** "Try again" was tapped: it is being sent again now. */
  trying: boolean
  onRetry: () => void
  onStaff: () => void
}) {
  const T = linesFor(lang)
  return (
    <div className="kb-unsent" role="alert">
      <p>{T.kioskNotSent}</p>
      <div className="kb-unsent-actions">
        <button type="button" className="kb-unsent-retry" onClick={onRetry} disabled={trying}>
          {trying ? T.kioskTryingAgain : T.kioskTryAgain}
        </button>
        <button type="button" className="kb-unsent-staff" onClick={onStaff}>
          {T.kioskGetStaff}
        </button>
      </div>
    </div>
  )
}

/** "Get a staff member": the form is hidden while they fetch one, and kept for when they are back. */
export function KioskHelp({ lang, onBack }: { lang: Language; onBack: () => void }) {
  const T = linesFor(lang)
  return (
    <div className="kb-away kb-help" role="dialog" aria-modal="true" aria-labelledby="kb-help-title">
      <div className="kb-away-box">
        <h1 id="kb-help-title">{T.kioskHelpTitle}</h1>
        <p>{T.kioskHelpSub}</p>
        <button type="button" className="kb-still" onClick={onBack}>{T.kioskHelpBack}</button>
      </div>
    </div>
  )
}
