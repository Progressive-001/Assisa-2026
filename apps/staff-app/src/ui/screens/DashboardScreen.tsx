import { useEffect, useState } from 'react'
import NeedsYou from '../organisms/NeedsYou'
import DashHero from '../organisms/DashHero'
import TodayImpact from '../organisms/TodayImpact'
import DayStory from '../organisms/DayStory'
import LiveWorkspace from '../organisms/LiveWorkspace'
import { useStore } from '../../app/store'
import { REFRESH_MS } from '../../features/kiosk/desk'
import { chooseFilter, countsExamples, needCount, needsYou, type Filter } from '../../features/case/caseList'

// The dashboard, a command centre with a pulse: who needs this staff member, then Assisa's live
// workspace (the cases she is working on now and the bank's systems she is asking), the customers
// waiting on a person, today's impact in one number and a chart, then her day as an activity log.
// Helping a walk-in customer in person is the "+" in the rail.
export default function DashboardScreen() {
  const { session, requests, go, saving, refresh } = useStore()
  const loading = saving.state === 'loading' && !requests.length
  // While the dashboard is open, forms finished at the kiosk and decisions made elsewhere arrive by themselves.
  useEffect(() => {
    void refresh()
    const t = window.setInterval(() => void refresh(), REFRESH_MS)
    return () => window.clearInterval(t)
  }, [refresh])
  // The greeting, today's numbers and the feed's times follow the clock while the dashboard is open.
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 60_000)
    return () => window.clearInterval(t)
  }, [])
  // The demo sign-in counts the example requests: they are the demo's day.
  const examples = countsExamples(session)
  const rows = needsYou(requests, session, examples)
  const count = needCount(rows)
  const list = (filter: Filter) => {
    chooseFilter(filter)
    go({ name: 'requests' })
  }

  return (
    <div className={`dash${rows.length || loading ? '' : ' is-clear'}`}>
      <DashHero now={now} count={count} loading={loading} examples={examples && requests.some((r) => r.example)} />

      <LiveWorkspace examples={examples} />

      <div className="dash-grid">
        <section className="dash-needs" aria-labelledby="needs-title">
          {/* With nobody waiting, the heading is for screen readers only: the line below says it all. */}
          <div className={`dash-sec-head${rows.length || loading ? '' : ' sr-only'}`}>
            <h2 id="needs-title">Needs you</h2>
            <span className="dash-sec-note">Longest wait first</span>
          </div>
          <NeedsYou loading={loading} />
        </section>

        <TodayImpact now={now.getTime()} loading={loading} examples={examples} onPick={list} />

        <DayStory now={now} loading={loading} examples={examples} onAll={() => list('all')} />
      </div>
    </div>
  )
}
