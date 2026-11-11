import { useEffect, useState } from 'react'
import NeedsYou from '../organisms/NeedsYou'
import ArrowIcon from '../atoms/ArrowIcon'
import { useStore } from '../../app/store'
import { formOf } from '../../data/forms'
import { caseNote, DESK_STAGE, deskStage, REFRESH_MS, type DeskStage } from '../../features/kiosk/desk'
import { amountOf, assisaToday, chooseFilter, lastActivity, nairaShort, needCount, needsLine, needsYou, recentFeed, shortName, type Filter } from '../../features/case/caseList'
import { naira, outcomeShort, spanWords, STAFF_OUTCOME, TONE } from '../../features/case/caseWords'
import { formatTime, STATUS } from '../../lib/format'
import type { AssistedRequest, Status } from '../../types'

const greeting = (now: Date) => {
  const h = now.getHours()
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}

/** "16:20" today, "10 Nov" before. */
const when = (at: number, now: Date) => (new Date(at).toDateString() === now.toDateString() ? formatTime(at) : new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }))

// The dashboard: who needs this staff member now, one line on what Assisa did today, then what
// happened lately. Helping a walk-in customer in person is the "+" in the rail.
export default function DashboardScreen() {
  const { session, requests, go, saving, refresh } = useStore()
  const loading = saving.state === 'loading' && !requests.length
  // While the dashboard is open, forms finished at the kiosk and decisions made elsewhere arrive by themselves.
  useEffect(() => {
    void refresh()
    const t = window.setInterval(() => void refresh(), REFRESH_MS)
    return () => window.clearInterval(t)
  }, [refresh])
  // The greeting and the feed's times follow the clock while the dashboard is open.
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 60_000)
    return () => window.clearInterval(t)
  }, [])
  const count = needCount(needsYou(requests, session))
  const list = (filter: Filter) => {
    chooseFilter(filter)
    go({ name: 'requests' })
  }
  const where = session?.access === 'manager' ? 'All branches' : session?.branch
  const day = now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })

  return (
    <div className="dash">
      <header className="dash-head">
        <p className="dash-where">{where} · {day}</p>
        <h1>{greeting(now)}, {session?.name}</h1>
        <div className="dash-line">
          <p id="needs-line" className={count ? 'is-waiting' : 'is-clear'} aria-live="polite">
            {loading ? 'Loading…' : needsLine(count)}
          </p>
          <span className="live" data-tip="New customers and decisions made elsewhere appear by themselves" tabIndex={0}>
            <i aria-hidden="true" />
            Live
          </span>
        </div>
      </header>

      <NeedsYou loading={loading} />

      <Today requests={requests} loading={loading} onPick={list} />

      <section className="feed" aria-labelledby="feed-title">
        <div className="feed-head">
          <h2 id="feed-title">Recent</h2>
          <button type="button" className="link" onClick={() => list('all')}>All requests <ArrowIcon /></button>
        </div>
        <Recent requests={requests} loading={loading} now={now} />
      </section>
    </div>
  )
}

/** "Assisa today": one slim line of what she did, each part opening the matching list. */
function Today({ requests, loading, onPick }: { requests: AssistedRequest[]; loading: boolean; onPick: (f: Filter) => void }) {
  const t = assisaToday(requests)
  const stats: { value: string; label: string; zero: boolean; filter: Filter; tip: string }[] = [
    { value: String(t.handled), label: 'handled on her own', zero: !t.handled, filter: 'solved', tip: 'Fixed or found with no person needed' },
    { value: nairaShort(t.returned), label: 'back to customers', zero: !t.returned, filter: 'solved', tip: t.returned ? `${naira(t.returned)} refunded or reversed today` : 'Refunded or reversed today' },
    { value: t.median === undefined ? '—' : spanWords(t.median), label: 'to solve', zero: t.median === undefined, filter: 'solved', tip: 'The middle time from Assisa starting to done' },
    { value: String(t.team), label: 'with a team', zero: !t.team, filter: 'team', tip: 'A blocked card, a dispute, or a case a person carries on' },
  ]
  return (
    <section className="today" aria-label="Assisa today">
      <span className="today-k">
        <span className="today-mark" aria-hidden="true">A</span>
        Assisa today
      </span>
      <ul className="today-stats">
        {stats.map((s) => (
          <li key={s.label}>
            <button type="button" className={`today-stat${s.zero ? ' is-zero' : ''}`} onClick={() => onPick(s.filter)} data-tip={s.tip}>
              {loading ? <span className="shimmer today-shimmer" aria-label="Loading" /> : <b>{s.value}</b>}
              <span>{s.label}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** The status's colour in the feed, when there is no case. */
const STATUS_TONE: Record<Status, string> = { draft: 'staff', pending: 'checking', submitted: 'good', printed: 'wait', failed: 'stop', rejected: 'stop' }
const STAGE_TONE: Record<DeskStage, string> = { 'at-kiosk': 'checking', 'waiting-id': 'wait', 'name-review': 'wait', 'not-verified': 'stop', ready: 'good', approve: 'ask' }

/** Where it ended, in a few words with its colour (never colour alone); the full words on hover. With
 *  no case, where the form is: its stage at the desk, or its status. */
function Outcome({ request }: { request: AssistedRequest }) {
  const c = request.caseFile
  const stage = deskStage(request)
  const words = outcomeShort(c) ?? (stage ? DESK_STAGE[stage].label : STATUS[request.status].label)
  const tone = c ? (c.state === 'approval' ? 'ask' : c.state === 'checking' ? 'checking' : c.outcome ? TONE[c.outcome] : 'staff') : stage ? STAGE_TONE[stage] : STATUS_TONE[request.status]
  const tip = c ? (caseNote(request) ?? (c.outcome ? STAFF_OUTCOME[c.outcome] : undefined)) : stage ? DESK_STAGE[stage].hint : STATUS[request.status].hint
  return (
    <span className={`feed-chip is-${tone}`} title={tip}>
      {tone === 'good' ? (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="m6 12.5 4 4L18 8.5" />
        </svg>
      ) : (
        <i aria-hidden="true" />
      )}
      {words}
    </span>
  )
}

/** "Recent": a light feed led by the customer's name. */
function Recent({ requests, loading, now }: { requests: AssistedRequest[]; loading: boolean; now: Date }) {
  const { go } = useStore()
  if (loading) {
    return (
      <ol className="feed-list" aria-busy="true" aria-label="Loading">
        {[0, 1, 2].map((i) => (
          <li key={i} className="feed-row is-loading">
            <span className="shimmer shimmer-line" />
            <span className="shimmer shimmer-line is-short" />
          </li>
        ))}
      </ol>
    )
  }
  const rows = recentFeed(requests)
  if (!rows.length) return <p className="feed-empty">No requests yet.</p>
  return (
    <ol className="feed-list">
      {rows.map((r) => {
        const amount = amountOf(r)
        const what = r.values.complaintType?.value ?? formOf(r).name
        // A draft continues with the customer; anything else opens its page.
        const open = () => go(r.status === 'draft' && r.channel !== 'kiosk' ? { name: 'new', id: r.id } : { name: 'request', id: r.id })
        return (
          <li key={r.id}>
            <button type="button" className="feed-row" onClick={open}>
              <b className={`feed-name${shortName(r) ? '' : ' is-unnamed'}`}>{shortName(r) || 'New customer'}</b>
              <span className="feed-what">
                {what}
                {amount !== undefined && <span> · {naira(amount)}</span>}
              </span>
              <Outcome request={r} />
              <time className="feed-time" dateTime={new Date(lastActivity(r)).toISOString()}>{when(lastActivity(r), now)}</time>
            </button>
          </li>
        )
      })}
    </ol>
  )
}
