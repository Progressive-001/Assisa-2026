import { useState } from 'react'
import { answerFor, askedDetail } from '../../features/guest/kioskDemo'
import { lineFor, storyFor, titleFor, type Scenario } from '../../features/guest/scenarios'
import { linesFor, type Language } from '../../features/language/lines'
import type { AssistedRequest } from '../../types'

// The kiosk demo's made-up situation: the card in Assisa's turn before the conversation (what
// happened, what to try saying, the details to use), and the strip just above the typing box, where
// the detail she is asking for becomes one tap to answer.

const Svg = ({ d }: { d: string }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path fill="currentColor" d={d} />
  </svg>
)
const TAP = 'M9 11.2V5.5a1.5 1.5 0 1 1 3 0v4.7l4.6.9a2 2 0 0 1 1.6 2.3l-.9 5.1A2 2 0 0 1 15.3 20H10a2 2 0 0 1-1.6-.8L5 14.6a1.4 1.4 0 0 1 2.1-1.9L9 14.4v-3.2Z'
const CARD = 'M3 5h18v14H3V5Zm2 2v10h14V7H5Zm2 2h4v4H7V9Zm6 0h4v1.5h-4V9Zm0 3h4v1.5h-4V12Zm-6 3h10v1.5H7V15Z'

/** In Assisa's turn: the whole situation, to read before starting. */
export function SituationCard({ scenario, lang }: { scenario: Scenario; lang: Language }) {
  const T = linesFor(lang)
  return (
    <div className="kd-card">
      <p className="kd-card-k">
        {T.demoSituation}
        <span>{scenario.amount}</span>
      </p>
      <p className="kd-card-title">{titleFor(scenario, lang)}</p>
      <p className="kd-card-story">{storyFor(scenario, lang)}</p>
      <p className="kd-card-try">
        <span>{T.demoTrySaying}</span>“{lineFor(scenario, lang)}”
      </p>
      <dl className="kd-card-details" aria-label={T.demoDetails}>
        {scenario.details.map((d) => (
          <div key={d.label}>
            <dt>{d.label}</dt>
            <dd>{d.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

/** Above the typing box: one tap to say the story, or to answer with the detail she asks for; the
 *  rest of the details one tap away. Tapping sends it as if typed (it counts as a message). */
export function DetailStrip({ scenario, request, lang, locked, onSay }: { scenario: Scenario; request: AssistedRequest; lang: Language; locked: boolean; onSay: (text: string) => void }) {
  const T = linesFor(lang)
  const [open, setOpen] = useState(false)
  if (locked || request.phase === 'confirmed' || request.phase === 'closed') return null
  const asked = askedDetail(request, scenario)
  const story = request.phase === 'story' && !request.pending
  return (
    <div className="kd-strip">
      {story ? (
        <button type="button" className="kd-say" onClick={() => onSay(lineFor(scenario, lang))}>
          <span className="kd-say-k">
            <Svg d={TAP} />
            {T.demoTapToSay}
          </span>
          <span className="kd-say-v">“{lineFor(scenario, lang)}”</span>
        </button>
      ) : asked ? (
        <button type="button" className="kd-say is-asked" onClick={() => onSay(answerFor(asked))}>
          <span className="kd-say-k">
            <Svg d={TAP} />
            {T.demoAsking} · {asked.label}
          </span>
          <span className="kd-say-v">{asked.value}</span>
          <span className="kd-say-go">{T.demoTapToAnswer}</span>
        </button>
      ) : null}
      <button type="button" className={`kd-more${open ? ' is-on' : ''}`} aria-expanded={open} onClick={() => setOpen((o) => !o)} aria-label={T.demoDetails} data-tip={T.demoDetails}>
        <Svg d={CARD} />
        {!story && !asked && <span>{T.demoDetails}</span>}
      </button>
      {open && (
        <dl className="kd-strip-all">
          {scenario.details.map((d) => (
            <div key={d.label}>
              <dt>{d.label}</dt>
              <dd>{d.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  )
}
