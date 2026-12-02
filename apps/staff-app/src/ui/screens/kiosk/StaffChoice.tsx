// The "who is attending to you" question, as the conversation and the form screen both ask it.
import type { CSSProperties } from 'react'
import { linesFor, type Language } from '../../../features/language/lines'
import type { KioskStaff } from '../../../features/kiosk/kiosk'
import { initials } from './shared'

/** "Who is attending to you today?": the staff on duty, and "anyone". The form screen's ending asks it the way the
 *  conversation's ending does (the same words and tiles); the form goes to the one picked. `onPick` with no name is
 *  "anyone available". */
export function StaffChoice({ staff, lang, onPick }: { staff: KioskStaff[]; lang: Language; onPick: (name?: string) => void }) {
  const T = linesFor(lang)
  return (
    <div className="kb-body">
      <div className="kb-thread">
        <div className="kb-stream">
          <div className="kb-col" aria-live="polite">
            <div className="kb-say is-now">
              <span className="kb-who" aria-hidden="true">A</span>
              <div className="kb-lines">
                <p>
                  {T.kioskStaff}
                  <small>{T.kioskStaffSub}</small>
                </p>
              </div>
            </div>
            <div className="kb-tiles kb-tiles-staff" role="group" aria-label={T.kioskStaff}>
              {staff.map((s, i) => (
                <button key={s.name} type="button" className="kb-tile" style={{ '--i': i } as CSSProperties} onClick={() => onPick(s.name)}>
                  <span className="kb-ini">{initials(s.name)}</span>
                  <b>{s.name}</b>
                </button>
              ))}
              <button type="button" className="kb-tile" style={{ '--i': staff.length } as CSSProperties} onClick={() => onPick()}>
                <span className="kb-ini is-any" aria-hidden="true">★</span>
                <b>{T.kioskAnyoneTitle}</b>
                <small>{T.kioskAnyoneSub}</small>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
