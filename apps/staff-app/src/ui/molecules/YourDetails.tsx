import { linesFor, type Language } from '../../features/language/lines'
import { readbackCard } from '../../features/assistant/agent'
import { formOf } from '../../data/forms'
import { REVEAL_S, toggleDetails } from '../../features/kiosk/reveal'
import { useRevealLeft } from '../../features/kiosk/useReveal'
import type { AssistedRequest } from '../../types'

// "Your details", while the conversation is still going.
//
// The only place a customer could see what they had given was the read-back card, at the very end —
// seven minutes in, after every question. Anyone half-way through, wondering what the form says
// about them, had to finish the whole thing to find out. A real person behind a desk answers "what
// have you got so far?" in one breath, without waiting for the end; so does this.
//
// It is the same card as the read-back, built from the same `readbackCard`, so the two can never
// disagree about what is on the form. Private details are masked by the same rule, and unlocked by
// the same 20-second "Show my details" — this is a public screen, and a preview must not be a way
// around that.

export default function YourDetails({ request, lang }: { request: AssistedRequest; lang?: Language }) {
  const T = linesFor(lang ?? request.language)
  const card = readbackCard(request.values, formOf(request), T).filter((row) => row.display && row.display !== '—')
  const left = useRevealLeft(request.id)
  const revealed = left !== undefined
  if (card.length === 0) return null
  const canReveal = card.some((row) => row.full !== row.display)

  return (
    <details className="yd">
      <summary className="yd-open">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path fill="currentColor" d="M6 2h9l5 5v15H6V2Zm8 1.5V8h4.5L14 3.5ZM8 11v2h8v-2H8Zm0 4v2h8v-2H8Z" />
        </svg>
        <span>{T.yourDetails}</span>
        <small>{T.yourDetailsSoFar({ n: card.length })}</small>
      </summary>

      {(['customer', 'complaint'] as const).map((part) => {
        const rows = card.filter((row) => row.part === part)
        if (rows.length === 0) return null
        return (
          <section key={part} className="yd-part">
            <h4 className="yd-part-title">{part === 'customer' ? T.cardYourDetails : T.cardWhatHappened}</h4>
            <dl className="yd-list">
              {rows.map((row) => (
                <div key={row.key}>
                  <dt>{row.label}</dt>
                  <dd className={revealed && row.full !== row.display ? 'is-shown' : undefined}>{revealed ? row.full : row.display}</dd>
                </div>
              ))}
            </dl>
          </section>
        )
      })}

      {canReveal && (
        <div className={`card-reveal${revealed ? ' is-on' : ''}`}>
          <button type="button" className="reveal-btn" aria-pressed={revealed} onClick={() => toggleDetails(request.id)}>
            <svg className="reveal-eye" viewBox="0 0 24 24" aria-hidden="true">
              {revealed ? (
                <path fill="currentColor" d="M12 7a5 5 0 0 1 4.64 6.83l2.92 2.92A11.8 11.8 0 0 0 23 12c-1.73-4.39-6-7.5-11-7.5-1.4 0-2.74.25-3.98.7l2.16 2.16C10.74 7.13 11.35 7 12 7ZM2 4.27l2.28 2.28.46.46A11.8 11.8 0 0 0 1 12c1.73 4.39 6 7.5 11 7.5 1.55 0 3.03-.3 4.38-.84l.42.42L19.73 22 21 20.73 3.27 3 2 4.27ZM7.53 9.8l1.55 1.55A3 3 0 0 0 12 15c.22 0 .44-.03.65-.08l1.55 1.55A5 5 0 0 1 7.53 9.8Zm4.31-.78 3.15 3.15.02-.16a3 3 0 0 0-3-3l-.17.01Z" />
              ) : (
                <path fill="currentColor" d="M12 4.5C7 4.5 2.73 7.61 1 12c1.73 4.39 6 7.5 11 7.5s9.27-3.11 11-7.5c-1.73-4.39-6-7.5-11-7.5ZM12 17a5 5 0 1 1 0-10 5 5 0 0 1 0 10Zm0-8a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z" />
              )}
            </svg>
            <span>{revealed ? T.cardHideDetails : T.cardShowDetails}</span>
            {revealed && (
              <span className="reveal-clock" aria-hidden="true">
                <svg viewBox="0 0 28 28">
                  <circle className="reveal-track" cx="14" cy="14" r="12" />
                  <circle className="reveal-arc" cx="14" cy="14" r="12" pathLength={100} style={{ strokeDashoffset: 100 - (left / REVEAL_S) * 100 }} />
                </svg>
                <b>{left}</b>
              </span>
            )}
          </button>
          <p className="reveal-hint">{revealed ? T.cardDetailsShown : T.cardDetailsHidden}</p>
        </div>
      )}

      {card.length > 0 && <p className="yd-hint">{T.yourDetailsHint}</p>}
    </details>
  )
}
