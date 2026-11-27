import { linesFor, type Language } from '../../features/language/lines'

// "Read it to me", on the read-back card (Bank Privacy Mode, where her recorded pieces are on this
// tablet): one round speaker control, centred under the details, for a customer who can't read
// them. A tap and she reads them in her own voice, joined on the tablet (features/voice/readAloud):
// nothing is sent anywhere. While she reads, the speaker gives way to a stop square inside a soft
// ring that breathes; another tap, or the customer speaking, stops her. Its name is its tooltip, on
// hover and on keyboard focus, and what a screen reader says; no other words are needed beside it.

export default function ReadItToMe({ reading, onToggle, lang }: { reading: boolean; onToggle: () => void; lang?: Language }) {
  const T = linesFor(lang)
  const name = reading ? T.readItStop : T.readItToMe
  return (
    <div className="read-it">
      <button type="button" className={`read-it-btn${reading ? ' is-reading' : ''}`} aria-label={T.readItToMe} aria-pressed={reading} data-tip={name} onClick={onToggle}>
        {reading && <span className="read-it-ring" aria-hidden="true" />}
        <svg viewBox="0 0 24 24" aria-hidden="true">
          {reading ? (
            <rect x="7" y="7" width="10" height="10" rx="2.2" fill="currentColor" />
          ) : (
            <>
              <path fill="currentColor" d="M4 9.2v5.6c0 .6.4 1 1 1h2.6l3.8 3.3c.6.5 1.6.1 1.6-.8V5.7c0-.9-1-1.3-1.6-.8L7.6 8.2H5c-.6 0-1 .4-1 1Z" />
              <path fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" d="M16 9a4.2 4.2 0 0 1 0 6M18.6 6.4a8 8 0 0 1 0 11.2" />
            </>
          )}
        </svg>
      </button>
    </div>
  )
}
