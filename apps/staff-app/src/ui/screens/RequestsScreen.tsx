import { useEffect, useRef, useState } from 'react'
import RequestTable from '../organisms/RequestTable'
import { keepShown, shownIn } from '../../app/address'
import { useStore } from '../../app/store'
import { REFRESH_MS } from '../../features/kiosk/desk'
import { chooseFilter, chosenFilter } from '../../features/case/caseList'
import { filterOf, inView, listed, MAIN_VIEWS, MORE_VIEWS, viewLabel, viewOf, type View } from '../../features/case/caseView'
import type { Status } from '../../types'

/** Every view of the list (the address may name one: ?show=…). */
const VIEWS: readonly View[] = [...MAIN_VIEWS, ...MORE_VIEWS]

// What each view holds, on hover.
const VIEW_TIP: Record<string, string> = {
  needs: 'Refunds to approve and IDs to check',
  solved: 'Fixed, found or paid back',
  team: 'With the fraud team or a staff member',
  all: 'Everything but forms left at the kiosk',
}
const EMPTY: Record<string, string> = { needs: 'Nothing needs you right now.', solved: 'Nothing solved yet.', team: 'Nothing with a team.' }

export default function RequestsScreen() {
  const { requests, session, saving, refresh, older, showOlder } = useStore()
  const loading = saving.state === 'loading' && !requests.length
  // The dashboard's tiles open the list on their own filter.
  // The view named in the address (a reload, or coming Back from a request); else the one the
  // dashboard's tiles chose. It is kept in the address, so a reload shows the same list. What is
  // typed in the search box never goes there (it may be a customer's name).
  const [view, setView] = useState<View>(() => (typeof window === 'undefined' ? undefined : shownIn(window.location.search, VIEWS)) ?? viewOf(chosenFilter()))
  useEffect(() => {
    chooseFilter(filterOf(view))
    keepShown(view, 'all')
  }, [view])
  const [query, setQuery] = useState('')
  const [more, setMore] = useState(false)
  const moreRef = useRef<HTMLDivElement>(null)
  const pick = (v: View) => {
    chooseFilter(filterOf(v))
    setView(v)
    setMore(false)
  }
  const shown = listed(requests, view, query)
  const count = (v: View) => requests.filter((r) => inView(r, v)).length
  const inMore = (MORE_VIEWS as View[]).includes(view)
  const searching = !!query.trim()

  // Forms finished at the kiosk arrive by themselves while the list is open.
  useEffect(() => {
    const t = window.setInterval(() => void refresh(), REFRESH_MS)
    return () => window.clearInterval(t)
  }, [refresh])

  // "More" closes on a click outside it or on Escape.
  useEffect(() => {
    if (!more) return
    const away = (e: PointerEvent) => {
      if (!moreRef.current?.contains(e.target as Node)) setMore(false)
    }
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMore(false)
    }
    document.addEventListener('pointerdown', away)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('pointerdown', away)
      document.removeEventListener('keydown', esc)
    }
  }, [more])

  return (
    <div className="ib-page">
      {/* The top bar names the page: here, the views and the search on one line. */}
      <h1 className="sr-only">Requests</h1>
      <div className="ib-top">
        <div className={`ib-views${searching ? ' is-searching' : ''}`} role="group" aria-label="Show">
          {MAIN_VIEWS.map((v) => (
            <button key={v} type="button" className={`ib-seg${view === v ? ' is-on' : ''}${v === 'needs' && count(v) ? ' is-urgent' : ''}`} aria-pressed={view === v} onClick={() => pick(v)} title={VIEW_TIP[v]}>
              {viewLabel(v)}
              <span className="ib-count">{count(v)}</span>
            </button>
          ))}
          <div className="ib-more" ref={moreRef}>
            <button type="button" className={`ib-seg${inMore ? ' is-on' : ''}`} aria-expanded={more} aria-haspopup="true" aria-pressed={inMore} onClick={() => setMore((m) => !m)} title="By status">
              {inMore ? viewLabel(view) : 'More'}
              {inMore && <span className="ib-count">{count(view)}</span>}
              <svg className="ib-caret" viewBox="0 0 24 24" aria-hidden="true">
                <path d="m7 10 5 5 5-5" />
              </svg>
            </button>
            {more && (
              <div className="ib-menu" role="group" aria-label="By status">
                {MORE_VIEWS.map((s: Status) => (
                  <button key={s} type="button" className={view === s ? 'is-on' : ''} aria-pressed={view === s} onClick={() => pick(s)}>
                    {viewLabel(s)}
                    <span className="ib-count">{count(s)}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
        <label className="ib-search" title={session?.access === 'manager' ? 'Every branch' : `Only ${session?.branch ?? 'your branch'}`}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="10.5" cy="10.5" r="6" />
            <path d="m15 15 4.5 4.5" />
          </svg>
          <span className="sr-only">Search by name, ticket or draft ID</span>
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Name, ticket or ID" />
        </label>
      </div>

      {searching && (
        <p className="ib-found small muted" role="status">
          {shown.length === 1 ? '1 match' : `${shown.length} matches`} {older?.more ? `in the newest ${requests.length}` : 'in every request'}
        </p>
      )}
      <RequestTable requests={shown} loading={loading} empty={searching ? 'No one matches that.' : (EMPTY[view] ?? 'No requests here yet.')} />
      {/* The list comes a page at a time, newest first: the rest, when asked for. */}
      {older?.more && !loading && (
        <div className="ib-older">
          <button type="button" className="ghost" onClick={() => void showOlder()} disabled={older.loading} aria-busy={older.loading}>
            {older.loading ? 'Loading…' : 'Show older requests'}
          </button>
        </div>
      )}
    </div>
  )
}
