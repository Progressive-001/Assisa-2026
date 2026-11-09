import { useState } from 'react'
import { RATINGS, type Rating } from '../../features/kiosk/measure'
import { linesFor, type Language } from '../../features/language/lines'

// The kiosk's last screen, in both designs: one tap, "How easy was this?". Only the answer is kept
// (a count for the design they used), never who gave it.

const FACES: Record<Rating, string> = {
  easy: 'M8 14.5c1 1.4 2.4 2 4 2s3-.6 4-2',
  okay: 'M8.5 15h7',
  hard: 'M8 16.5c1-1.4 2.4-2 4-2s3 .6 4 2',
}

/** `lit`: the answer Assisa is saying aloud now (its place), lit up as she says it. */
export default function KioskRating({ lang, onRate, lit }: { lang: Language; onRate: (rating: Rating) => void; lit?: number }) {
  const T = linesFor(lang)
  const [given, setGiven] = useState<Rating>()
  const label: Record<Rating, string> = { easy: T.kioskEasyYes, okay: T.kioskEasyOkay, hard: T.kioskEasyHard }
  return (
    <div className="kiosk-rating" role="group" aria-labelledby="kr-ask">
      <p id="kr-ask" className="kr-ask">{given ? T.kioskThanksRating : T.kioskEasy}</p>
      <div className="kr-row">
        {RATINGS.map((r, i) => (
          <button
            key={r}
            type="button"
            className={`kr-pick is-${r}${given === r ? ' is-on' : ''}${lit === i && !given ? ' is-said' : ''}`}
            aria-pressed={given === r}
            disabled={!!given && given !== r}
            onClick={() => {
              if (given) return
              setGiven(r)
              onRate(r)
            }}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="12" cy="12" r="9.5" />
              <circle cx="9" cy="10" r="1.2" className="kr-eye" />
              <circle cx="15" cy="10" r="1.2" className="kr-eye" />
              <path d={FACES[r]} />
            </svg>
            {label[r]}
          </button>
        ))}
      </div>
    </div>
  )
}
