import { useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from '../../app/store'
import { replayRun } from '../../data/seed'
import { todayImpact } from '../../features/case/caseList'
import { spanWords } from '../../features/case/caseWords'
import { activeSystems, liveRuns, replayAt, systemsToday } from '../../features/case/liveRuns'
import type { AssistedRequest } from '../../types'
import RunCard from '../molecules/RunCard'
import SystemsMap from '../molecules/SystemsMap'

/** How often the workspace's clock moves while it is in view: often while a case runs. */
const TICK_MS = 500
const IDLE_TICK_MS = 30_000
/** The first example run after the dashboard opens, then one every 25–40 s. */
const FIRST_REPLAY_MS = 2500
const replayGap = () => 25_000 + Math.random() * 15_000

/** True while the tab is in view. */
function useVisible() {
  const [visible, setVisible] = useState(() => typeof document === 'undefined' || !document.hidden)
  useEffect(() => {
    const seen = () => setVisible(!document.hidden)
    document.addEventListener('visibilitychange', seen)
    return () => document.removeEventListener('visibilitychange', seen)
  }, [])
  return visible
}

/** On a demo sign-in only: example runs played in this component's own state, so a sales demo
 *  moves. Never saved, never in the store, never counted in the day's numbers. Paused while the tab
 *  is hidden. The newest two are kept (one running, the one before it finished). */
function useReplay(on: boolean, visible: boolean, branch: string, staff: string): AssistedRequest[] {
  const [runs, setRuns] = useState<AssistedRequest[]>([])
  const count = useRef(0)
  useEffect(() => {
    if (!on || !visible) return
    let timer = 0
    const next = (wait: number) => {
      timer = window.setTimeout(() => {
        setRuns((was) => [replayRun(count.current++, Date.now(), branch, staff), ...was].slice(0, 2))
        next(replayGap())
      }, wait)
    }
    next(FIRST_REPLAY_MS)
    return () => window.clearTimeout(timer)
  }, [on, visible, branch, staff])
  return on ? runs : []
}

// Assisa's live workspace: the cases she is working on right now, as runs with their steps, the
// call she is making and a timer, beside a map of the bank's systems she talks to.
export default function LiveWorkspace({ examples }: { examples: boolean }) {
  const { requests, session, go } = useStore()
  const visible = useVisible()
  const replays = useReplay(examples, visible, session?.branch ?? '', session?.name ?? '')
  const [now, setNow] = useState(() => Date.now())
  const busy = replays.length > 0 || requests.some((r) => r.caseFile?.state === 'checking')
  useEffect(() => {
    if (!visible) return
    const t = window.setInterval(() => setNow(Date.now()), busy ? TICK_MS : IDLE_TICK_MS)
    return () => window.clearInterval(t)
  }, [visible, busy])

  const frames = useMemo(() => replays.flatMap((r) => replayAt(r, now) ?? []), [replays, now])
  const runs = liveRuns([...requests, ...frames], now, examples).slice(0, 6)
  const working = runs.filter((r) => r.running).length
  const replayIds = new Set(replays.map((r) => r.id))
  const systems = systemsToday(requests, now, examples)
  const active = activeSystems(runs)
  const day = todayImpact(requests, now, examples)
  const calls = systems.reduce((sum, s) => sum + s.calls, 0)
  const firstDone = runs.findIndex((r) => !r.running)

  return (
    <section className="ws" aria-label="Assisa’s live workspace">
      <div className="ws-runs">
        <div className="ws-head">
          <h2 className={working ? 'is-working' : ''}>
            <i aria-hidden="true" />
            {working ? `Assisa is working on ${working === 1 ? 'one case' : `${working} cases`}` : 'Assisa is ready'}
          </h2>
          <span className="ws-note">Live · updates by itself</span>
        </div>
        {!working && <p className="ws-empty">Waiting for the next complaint. Assisa starts the moment a customer confirms.</p>}
        {runs.length > 0 && (
          <ol className="runs" aria-live="off">
            {runs.map((run, i) => [
              i === firstDone && (
                <li key="k" className="runs-k" aria-hidden="true">
                  Just finished
                </li>
              ),
              <RunCard key={run.request.id} run={run} replay={replayIds.has(run.request.id)} onOpen={replayIds.has(run.request.id) ? undefined : () => go({ name: 'request', id: run.request.id })} />,
            ])}
          </ol>
        )}
        {/* The day in three numbers, at the foot of the card */}
        <p className="ws-foot">
          <span>
            <b>{day.cases}</b> {day.cases === 1 ? 'case' : 'cases'} today
          </span>
          <span>
            <b>{calls}</b> {calls === 1 ? 'call' : 'calls'} to the bank
          </span>
          {day.median !== undefined && (
            <span>
              <b>{spanWords(day.median)}</b> median to solve
            </span>
          )}
        </p>
      </div>
      <SystemsMap systems={systems} active={active} now={now} pretend={!session?.email} />
    </section>
  )
}
