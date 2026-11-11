import { useState, type ReactNode } from 'react'
import { useStore } from '../../app/store'
import { byHour, STORY_FILTERS, storyFeed, storyFits, type Story, type StoryFilter, type StoryIcon } from '../../features/case/caseList'
import { formatTime } from '../../lib/format'
import ArrowIcon from '../atoms/ArrowIcon'

/** "16:20" today, "10 Nov" before. */
const when = (at: number, now: Date) => (new Date(at).toDateString() === now.toDateString() ? formatTime(at) : new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }))

/** A small line icon for each kind of outcome. */
const GLYPH: Record<StoryIcon, ReactNode> = {
  reversed: <path d="M4.5 10a7.5 7.5 0 0 1 13-3.5L19.5 8.5M19.5 4v4.5H15M19.5 14a7.5 7.5 0 0 1-13 3.5L4.5 15.5M4.5 20v-4.5H9" />,
  refunded: <path d="M12 4v10.5M7.5 10.5 12 15l4.5-4.5M5 19.5h14" />,
  blocked: <path d="M12 3.5 19 6v5.5c0 4.2-2.9 7.4-7 9-4.1-1.6-7-4.8-7-9V6l7-2.5ZM9 12l2.2 2.2L15.5 10" />,
  found: <path d="M12 3.5a8.5 8.5 0 1 1 0 17 8.5 8.5 0 0 1 0-17ZM8 12.3l2.7 2.7L16 9.6" />,
  back: <path d="M9 14 4.5 9.5 9 5M4.5 9.5h10a5 5 0 0 1 0 10H11" />,
  dispute: <path d="M5.5 21V4M5.5 4.5h11.5l-2.2 4 2.2 4H5.5" />,
  approval: <path d="M12 3.5a8.5 8.5 0 1 1 0 17 8.5 8.5 0 0 1 0-17ZM12 7.5V12l3 2" />,
  staff: <path d="M12 4.5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7ZM5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5" />,
  checking: <path d="M11 5a6 6 0 1 1 0 12 6 6 0 0 1 0-12ZM20 20l-4.6-4.6" />,
  sent: <path d="M4 11.5 20 4l-4.5 16-4-6.5L4 11.5ZM11.5 13.5 20 4" />,
  form: <path d="M7 3.5h7l4 4v13H7v-17ZM14 3.5V8h4M9.5 12.5h6M9.5 16h6" />,
  problem: <path d="M12 4.5 20.5 19.5h-17L12 4.5ZM12 10v4M12 17v.01" />,
}

// "What Assisa did today": an activity log of her day in plain sentences, grouped by the hour, an
// icon for each outcome, the newest first, with a chip to show one kind of outcome. Each row opens
// the request.
export default function DayStory({ now, loading, examples, onAll }: { now: Date; loading: boolean; examples: boolean; onAll: () => void }) {
  const { requests, go } = useStore()
  const [filter, setFilter] = useState<StoryFilter>('all')
  const { today, stories } = storyFeed(requests, now.getTime(), examples, 10)
  const shown = stories.filter((s) => storyFits(s, filter))
  const chips = STORY_FILTERS.map((f) => ({ ...f, count: stories.filter((s) => storyFits(s, f.id)).length })).filter((f) => f.id === 'all' || f.count > 0)
  // A draft continues with the customer; anything else opens its page.
  const open = (s: Story) => go(s.request.status === 'draft' && s.request.channel !== 'kiosk' && !s.request.caseFile ? { name: 'new', id: s.request.id } : { name: 'request', id: s.request.id })
  return (
    <section className="story" aria-labelledby="story-title">
      <div className="dash-sec-head">
        <h2 id="story-title">{today ? 'What Assisa did today' : 'What Assisa did lately'}</h2>
        <button type="button" className="link" onClick={onAll}>
          All requests <ArrowIcon />
        </button>
      </div>
      {loading ? (
        <ol className="story-list" aria-busy="true" aria-label="Loading">
          {[0, 1, 2].map((i) => (
            <li key={i} className="story-row is-loading">
              <span className="story-ic shimmer" />
              <span className="shimmer shimmer-line" />
            </li>
          ))}
        </ol>
      ) : stories.length === 0 ? (
        <p className="story-empty">Nothing yet. Each complaint Assisa looks into shows here, in a sentence.</p>
      ) : (
        <div className="story-list">
          {chips.length > 2 && (
            <div className="story-chips" role="group" aria-label="Show">
              {chips.map((f) => (
                <button key={f.id} type="button" className="story-chip" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
                  {f.label}
                  <span>{f.count}</span>
                </button>
              ))}
            </div>
          )}
          {byHour(shown).map((g) => (
            <section key={g.hour} className="story-hour" aria-label={g.hour}>
              <h3 className="story-hour-k">{g.hour}</h3>
              <ol>
                {g.stories.map((s) => (
                  <li key={s.request.id}>
                    <button type="button" className="story-row" onClick={() => open(s)}>
                      <span className={`story-ic is-${s.tone}`} aria-hidden="true">
                        <svg viewBox="0 0 24 24">{GLYPH[s.icon]}</svg>
                      </span>
                      <span className="story-text">
                        {s.parts.map((p, i) => (typeof p === 'string' ? <span key={i}>{p}</span> : <b key={i}>{p.b}</b>))}
                      </span>
                      <time className="story-time" dateTime={new Date(s.at).toISOString()}>{when(s.at, now)}</time>
                    </button>
                  </li>
                ))}
              </ol>
            </section>
          ))}
        </div>
      )}
    </section>
  )
}
