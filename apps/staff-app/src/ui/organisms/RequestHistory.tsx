import { useEffect, useState } from 'react'
import { useStore } from '../../app/store'
import { changedLabels, historyTitle, loadHistory, type HistoryEntry } from '../../features/request/saved'
import { formatDateTime } from '../../lib/format'

const SHOWN = 12 // the newest; the rest on request

// A request's history as the server recorded it: who did what, when (PRD v1.2 §18). Only the names
// of the details that changed, never what they were changed to. `onCount`: how many saves, once loaded.
export default function RequestHistory({ id, onCount }: { id: string; onCount?: (n: number) => void }) {
  const { session, saving } = useStore()
  const saved = saving.savedIds.has(id)
  const [entries, setEntries] = useState<HistoryEntry[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [all, setAll] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!session || !saved) return
    let live = true
    loadHistory(session, id).then(
      (got) => {
        if (!live) return
        setEntries(got)
        setFailed(false)
      },
      () => live && setFailed(true),
    )
    return () => {
      live = false
    }
    // Read again after each save, so a change shows here once it is saved.
  }, [session, id, saved, saving.savedAt, attempt])

  const total = entries?.length
  useEffect(() => {
    if (total !== undefined) onCount?.(total)
  }, [total, onCount])

  const newest = entries ? [...entries].reverse() : []
  const shown = all ? newest : newest.slice(0, SHOWN)

  return (
    <section className="history" aria-label="History" aria-busy={saved && !entries && !failed}>
      <p className="small muted history-note">Names what changed, never the values.</p>
      {!saved ? (
        <p className="muted small">Starts once this request is saved.</p>
      ) : failed && !entries ? (
        <div className="history-trouble">
          <p className="small">The history can’t be loaded right now.</p>
          <button type="button" className="ghost small-btn" onClick={() => setAttempt((n) => n + 1)}>Try again</button>
        </div>
      ) : !entries ? (
        <ol className="rq-log" aria-label="Loading the history">
          {[0, 1, 2].map((i) => (
            <li key={i} className="history-skeleton">
              <span className="shimmer shimmer-line is-short" />
              <span className="shimmer shimmer-line" />
            </li>
          ))}
        </ol>
      ) : (
        <>
          <ol className="rq-log">
            {shown.map((e, i) => {
              const what = changedLabels(e.fields)
              return (
                <li key={`${e.at}-${i}`}>
                  <time>{formatDateTime(e.at)}</time>
                  <b>{historyTitle(e)}</b>
                  <span>
                    {e.actor.name}
                    {what.length > 0 && ` · ${what.join(', ')}`}
                  </span>
                </li>
              )
            })}
          </ol>
          {newest.length > SHOWN && (
            <button type="button" className="link history-more" onClick={() => setAll((v) => !v)} aria-expanded={all}>
              {all ? 'Show the newest only' : `Show all ${newest.length}`}
            </button>
          )}
        </>
      )}
    </section>
  )
}
