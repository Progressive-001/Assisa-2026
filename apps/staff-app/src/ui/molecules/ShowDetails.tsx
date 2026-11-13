import { linesFor, type Language } from '../../features/language/lines'
import { REVEAL_S, toggleDetails } from '../../features/kiosk/reveal'
import { useRevealLeft } from '../../features/kiosk/useReveal'

// "Show my details", on the kiosk's read-back card. A banking hall is a public place, so the card
// and the form beside it mask the customer's phone, account number, email and home address; this
// one control shows them in full so the customer can check them. It is plainly temporary: it turns
// into "Hide my details" with a small ring that runs down, and they hide again by themselves
// (features/kiosk/reveal.ts), on a second tap, or when the customer leaves.

export default function ShowDetails({ id, lang }: { id: string; lang?: Language }) {
  const left = useRevealLeft(id)
  const on = left !== undefined
  const T = linesFor(lang)
  return (
    <div className={`card-reveal${on ? ' is-on' : ''}`}>
      <button type="button" className="reveal-btn" aria-pressed={on} onClick={() => toggleDetails(id)}>
        <svg className="reveal-eye" viewBox="0 0 24 24" aria-hidden="true">
          {on ? (
            <path fill="currentColor" d="M12 7a5 5 0 0 1 4.64 6.83l2.92 2.92A11.8 11.8 0 0 0 23 12c-1.73-4.39-6-7.5-11-7.5-1.4 0-2.74.25-3.98.7l2.16 2.16C10.74 7.13 11.35 7 12 7ZM2 4.27l2.28 2.28.46.46A11.8 11.8 0 0 0 1 12c1.73 4.39 6 7.5 11 7.5 1.55 0 3.03-.3 4.38-.84l.42.42L19.73 22 21 20.73 3.27 3 2 4.27ZM7.53 9.8l1.55 1.55A3 3 0 0 0 12 15c.22 0 .44-.03.65-.08l1.55 1.55A5 5 0 0 1 7.53 9.8Zm4.31-.78 3.15 3.15.02-.16a3 3 0 0 0-3-3l-.17.01Z" />
          ) : (
            <path fill="currentColor" d="M12 4.5C7 4.5 2.73 7.61 1 12c1.73 4.39 6 7.5 11 7.5s9.27-3.11 11-7.5c-1.73-4.39-6-7.5-11-7.5ZM12 17a5 5 0 1 1 0-10 5 5 0 0 1 0 10Zm0-8a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z" />
          )}
        </svg>
        <span>{on ? T.cardHideDetails : T.cardShowDetails}</span>
        {/* The time left, as a ring that runs down around the seconds (not read out second by second). */}
        {on && (
          <span className="reveal-clock" aria-hidden="true">
            <svg viewBox="0 0 28 28">
              <circle className="reveal-track" cx="14" cy="14" r="12" />
              <circle className="reveal-arc" cx="14" cy="14" r="12" pathLength={100} style={{ strokeDashoffset: 100 - (left / REVEAL_S) * 100 }} />
            </svg>
            <b>{left}</b>
          </span>
        )}
      </button>
      <p className="reveal-hint">{on ? T.cardDetailsShown : T.cardDetailsHidden}</p>
    </div>
  )
}
