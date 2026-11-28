import { useEffect, useState } from 'react'
import { answerFor, askedDetail, type Detail } from '../../features/guest/kioskDemo'
import { lineFor, storyFor, type Scenario } from '../../features/guest/scenarios'
import { linesFor, type Language } from '../../features/language/lines'
import type { AssistedRequest } from '../../types'

// The kiosk demo's made-up situation: the card in Assisa's turn before the conversation (the amount,
// and what happened; nothing more, so it is read in a glance), and the strip just above the typing
// box, where the story, and then each detail she asks for, is one tap to say. All the made-up details
// are behind one small button in the typing row (DetailsButton), so nothing sits there unasked.

const Svg = ({ d }: { d: string }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path fill="currentColor" d={d} />
  </svg>
)
const TAP = 'M9 11.2V5.5a1.5 1.5 0 1 1 3 0v4.7l4.6.9a2 2 0 0 1 1.6 2.3l-.9 5.1A2 2 0 0 1 15.3 20H10a2 2 0 0 1-1.6-.8L5 14.6a1.4 1.4 0 0 1 2.1-1.9L9 14.4v-3.2Z'
const CARD = 'M3 5h18v14H3V5Zm2 2v10h14V7H5Zm2 2h4v4H7V9Zm6 0h4v1.5h-4V9Zm0 3h4v1.5h-4V12Zm-6 3h10v1.5H7V15Z'

/** In Assisa's turn: the situation, to read before starting. Its name is their reply just above, and
 *  its made-up details come up one by one as she asks (the strip below). */
export function SituationCard({ scenario, lang }: { scenario: Scenario; lang: Language }) {
  const T = linesFor(lang)
  return (
    <div className="kd-card">
      <p className="kd-card-k">
        <span>{scenario.amount}</span>
      </p>
      <p className="kd-card-story">{storyFor(scenario, lang)}</p>
      <p className="kd-card-hint">{T.demoTapHint}</p>
    </div>
  )
}

/** The demo's turn is over for these: the conversation is confirmed, closed, or out of time. */
const over = (request: AssistedRequest, locked: boolean) => locked || request.phase === 'confirmed' || request.phase === 'closed'

/** In the typing row: all the made-up details, one tap away (its name on hover). */
export function DetailsButton({ request, lang, locked, open, onToggle }: { request: AssistedRequest; lang: Language; locked: boolean; open: boolean; onToggle: () => void }) {
  const T = linesFor(lang)
  if (over(request, locked)) return null
  return (
    <button type="button" className={`kd-more${open ? ' is-on' : ''}`} aria-expanded={open} onClick={onToggle} aria-label={T.demoDetails} data-tip={T.demoDetails}>
      <Svg d={CARD} />
    </button>
  )
}

/** How long a new made-up answer stays lit, if it isn't tapped. */
const STRIP_LIT_MS = 6000

/** Above the typing box, only when there is something to tap: the story to say, or the detail she
 *  asks for as the answer; and all the details, when opened (DetailsButton). Tapping sends it as if
 *  typed (it counts as a message). With no situation (one of the bank's own forms), only the
 *  made-up person's details. */
export function DetailStrip({ scenario, details, request, lang, locked, open, onSay }: { scenario?: Scenario; details: readonly Detail[]; request: AssistedRequest; lang: Language; locked: boolean; open: boolean; onSay: (text: string) => void }) {
  const T = linesFor(lang)
  const ended = over(request, locked)
  const asked = ended ? undefined : askedDetail(request, details)
  const story = !ended && !!scenario && request.phase === 'story' && !request.pending
  /*
   * The made-up answer lights up each time a new one appears (Assisa has said to tap the
   * made-up answers under the chat), and settles after a few seconds or once it is tapped. The same
   * as the answers under her questions (ChatPanel). No tag: the button already says "Tap to answer".
   */
  const shownKey = story ? 'story' : asked ? asked.label : ''
  const [seenKey, setSeenKey] = useState('')
  useEffect(() => {
    if (!shownKey) return
    const t = window.setTimeout(() => setSeenKey(shownKey), STRIP_LIT_MS)
    return () => window.clearTimeout(t)
  }, [shownKey])
  const lit = !!shownKey && seenKey !== shownKey
  const say = (text: string) => {
    setSeenKey(shownKey)
    onSay(text)
  }
  if (ended) return null
  if (!story && !asked && !open) return null
  return (
    <div className={`kd-strip${lit ? ' is-pointed' : ''}`}>
      {story && scenario ? (
        <button type="button" className="kd-say" onClick={() => say(lineFor(scenario, lang))}>
          <span className="kd-say-k">
            <Svg d={TAP} />
            {T.demoTapToSay}
          </span>
          <span className="kd-say-v">“{lineFor(scenario, lang)}”</span>
        </button>
      ) : asked ? (
        <button type="button" className="kd-say is-asked" onClick={() => say(answerFor(asked))}>
          <span className="kd-say-k">
            <Svg d={TAP} />
            {T.demoAsking} · {asked.label}
          </span>
          <span className="kd-say-v">{asked.value}</span>
          <span className="kd-say-go">{T.demoTapToAnswer}</span>
        </button>
      ) : null}
      {open && (
        <dl className="kd-strip-all">
          {details.map((d) => (
            <div key={d.key ?? d.label}>
              <dt>{d.label}</dt>
              <dd>{d.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  )
}
