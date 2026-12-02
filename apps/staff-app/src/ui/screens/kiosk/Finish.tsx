// The end of the kiosk: the reference, who to see, and then a clean slate.
import type { ReactNode } from 'react'
import { linesFor, type Language } from '../../../features/language/lines'
import { useFinishClock } from '../../../features/kiosk/finishClock'
import { FINISH_CLEAR_S } from '../../../features/kiosk/kiosk'
import type { Rating } from '../../../features/kiosk/measure'
import type { AssistedRequest } from '../../../types'
import KioskRating from '../../molecules/KioskRating'
import { Dial } from './Dial'
import { Icon } from './icons'
import { Svg } from './Svg'
import { initials } from './shared'

/** The end: the thread is gone; only the reference, who to see, and "with your ID". Then a clean slate. */
export function Finish({ request, looked, canGo, staff, lang, lit, line, idNote, noDeskTrip, pending, extra, onDone, onRate }: { request: AssistedRequest; /** Assisa looked into it in the bank's own systems, and it has a ticket there. */ looked: boolean; /** Nothing needs their ID: they may go. */ canGo: boolean; staff?: string; lang: Language; lit?: number; /** The closing line, when the caller has already chosen it. */ line?: string; /** With `noDeskTrip`: the one thing to do when their ID is needed (never a queue). */ idNote?: string; /** The form screen's ending: never send the customer to the desk; show `idNote` when there is one. */ noDeskTrip?: boolean; /** Assisa is still looking into it: no reference is shown yet (the one that shows now is not the one that is final). */ pending?: boolean; /** More to do on this screen (the demo's printed copy, and the bank's side). */ extra?: ReactNode; onDone: () => void; /** Without it there is no rating: the demo is never counted with a branch's visits. */ onRate?: (r: Rating) => void }) {
  const T = linesFor(lang)
  const ticket = looked ? request.caseFile?.ticket : undefined
  // The number stays until "Done"; only a screen left alone counts down and clears.
  const left = useFinishClock(onDone)
  return (
    <section className="kb-finish">
      <div className="kb-col">
        <div className="kb-say is-now">
          <span className="kb-who" aria-hidden="true">A</span>
          <div className="kb-lines">
            <p>{line ?? (ticket ? (canGo ? T.kioskCaseCanGo : T.kioskCaseReady) : T.kioskReady)}</p>
          </div>
        </div>
        <div className="kb-ref">
          {!pending && (
            <>
              <span className="kb-ref-label">{ticket ? T.kioskTicket : T.kioskReference}</span>
              <p className={`kb-ref-no${ticket ? ' is-ticket' : ''}`}>{ticket ?? request.id}</p>
            </>
          )}
          {noDeskTrip && idNote && (
          <div className="kb-goto">
            <span className="kb-ini is-any" aria-hidden="true">★</span>
            <p>
              <span className="kb-id">
                <Svg>{Icon.id}</Svg>
                {idNote}
              </span>
            </p>
          </div>
          )}
          {!canGo && !noDeskTrip && (
          <div className="kb-goto">
            <span className={`kb-ini${staff ? '' : ' is-any'}`} aria-hidden="true">{staff ? initials(staff) : '★'}</span>
            <p>
              {staff ? (
                <>
                  {T.kioskGoTo} <b>{staff}</b>
                </>
              ) : (
                <b>{T.kioskGoToDesk}</b>
              )}
              <span className="kb-id">
                <Svg>{Icon.id}</Svg>
                {T.kioskWithId}
              </span>
            </p>
          </div>
          )}
          <div className="kb-actions">
            <button type="button" className="kb-done" onClick={onDone}>{T.kioskDone}</button>
            {extra}
            <span className={`kb-clock${left === undefined ? ' is-staying' : ''}`} aria-live="polite">
              {left === undefined ? (
                T.kioskTakeTime
              ) : (
                <>
                  <Dial left={left} total={FINISH_CLEAR_S} />
                  {T.kioskClearing({ seconds: left })}
                </>
              )}
            </span>
          </div>
        </div>
        {onRate && <KioskRating lang={lang} onRate={onRate} lit={lit} />}
        <p className="kb-status kb-hidden">
          <Svg>{Icon.lock}</Svg>
          {T.kioskHidden}
        </p>
      </div>
    </section>
  )
}
