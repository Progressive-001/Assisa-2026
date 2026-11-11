import { amountOf } from '../../features/case/caseList'
import { naira } from '../../features/case/caseWords'
import { clockWords, type Run } from '../../features/case/liveRuns'

/** Where the customer is: the branch kiosk, or with a staff member at the console. */
function ChannelIcon({ channel }: { channel: Run['channel'] }) {
  const tip = channel === 'kiosk' ? 'At the branch kiosk, on their own' : 'With a staff member at the console'
  return (
    <span className="run-ch" data-tip={tip} aria-label={tip} role="img">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        {channel === 'kiosk' ? <path d="M7 3.5h10v13H7v-13ZM10 20.5h4M12 16.5v4M9.5 7.5h5" /> : <path d="M4 5.5h16v10H4v-10ZM9 19.5h6M12 15.5v4" />}
      </svg>
    </span>
  )
}

/** "Debited twice · ₦18,500" */
const whatOf = (run: Run) => {
  const amount = run.request.caseFile?.txn?.amount ?? amountOf(run.request)
  const what = run.request.values.complaintType?.value ?? 'Complaint'
  return amount !== undefined ? `${what} · ${naira(amount)}` : what
}

// One of Assisa's runs. Running: the customer, a timer, the step tracker, what she is doing now (a
// shimmering line) and the call she is making. Finished: one line with how it ended.
export default function RunCard({ run, replay, onOpen }: { run: Run; replay: boolean; onOpen?: () => void }) {
  const example = run.request.example
  const head = (
    <>
      <ChannelIcon channel={run.channel} />
      {onOpen ? (
        // The name opens the request; the whole card is its target.
        <button type="button" className="run-name run-open" onClick={onOpen}>
          {run.name}
        </button>
      ) : (
        <b className="run-name">{run.name}</b>
      )}
      <span className="run-what">{whatOf(run)}</span>
      {example && <span className="run-tag">{replay ? 'Example replay' : 'Example'}</span>}
    </>
  )
  if (!run.running) {
    return (
      <li className="run is-done">
        <span className="run-row">
          {head}
          <span className={`run-outcome is-${run.tone}`}>
            {run.tone === 'wait' ? (
              <i aria-hidden="true" />
            ) : (
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="m6 12.5 4 4L18 8.5" />
              </svg>
            )}
            {run.outcome}
          </span>
        </span>
      </li>
    )
  }
  return (
    <li className="run is-running">
      <span className="run-row">
        {head}
        <time className="run-timer" aria-label={`Running for ${clockWords(run.elapsed)}`}>
          {clockWords(run.elapsed)}
        </time>
      </span>
      <ol className="run-steps" aria-label="Steps">
        {run.steps.map((s, i) => (
          <li key={i} className={`is-${s.state}`}>
            <i aria-hidden="true">
              {s.state === 'done' && (
                <svg viewBox="0 0 24 24">
                  <path d="m6.5 12.5 3.6 3.6 7.4-8" />
                </svg>
              )}
            </i>
            <span>{s.word}</span>
            <span className="sr-only">{s.state === 'current' ? ', now' : s.state === 'todo' ? ', next' : s.state === 'problem' ? ', found a problem' : ', done'}</span>
          </li>
        ))}
      </ol>
      <span className="run-line">{run.line}</span>
      {run.tool && <code className="run-tool">{run.tool}</code>}
    </li>
  )
}
