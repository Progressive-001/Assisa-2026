import { useEffect, useRef, useState } from 'react'
import { pressData, type DataPress, type DataRun, type DataStep } from './dataFlow'

// A customer's right to their data, for a manager at the request's own branch: a copy of everything
// held on the request, and all of it deleted. Two icons, named on hover. Deleting can't be taken
// back, so it asks once more, saying what goes, with "Keep" under the finger.

type Props = {
  /** Whose details: the customer's name, or nothing when the form has none yet. */
  name: string
  id: string
  run: DataRun
}

export default function CustomerData({ name, id, run }: Props) {
  const [now, setNow] = useState<DataStep>({ step: 'idle' })
  const live = useRef(true)
  useEffect(() => {
    live.current = true
    return () => {
      live.current = false
    }
  }, [])
  const press = (button: DataPress) => void pressData(now, button, run, (s) => live.current && setNow(s))
  return <CustomerDataView name={name} id={id} now={now} press={press} />
}

/** What is on screen at each step. */
export function CustomerDataView({ name, id, now, press }: Pick<Props, 'name' | 'id'> & { now: DataStep; press: (button: DataPress) => void }) {
  const busy = now.step === 'busy'
  const asking = now.step === 'confirm' || (busy && now.what === 'delete')
  const whose = name ? `${name}’s details` : 'this request'

  return (
    <div className={`rq-data${asking ? ' is-asking' : ''}`}>
      {asking ? (
        <span className="rq-data-sure" role="group" aria-label={`Delete ${whose}?`} onKeyDown={(e) => e.key === 'Escape' && press('keep')}>
          <span className="rq-data-ask">
            <b>Delete {whose}?</b>
            <span>The form, the conversation and the case on {id} are removed for good.</span>
          </span>
          <button type="button" className="ghost small-btn" onClick={() => press('keep')} disabled={busy} autoFocus>Keep</button>
          <button type="button" className="secondary small-btn rq-data-yes" onClick={() => press('yes')} disabled={busy}>{busy ? 'Deleting…' : 'Delete for good'}</button>
        </span>
      ) : (
        <>
          <button type="button" className="rq-copy rq-tool" onClick={() => press('copy')} disabled={busy} aria-label="Download a copy of everything held on this request" data-tip="Download a copy of everything held">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 4.5v10.5" />
              <path d="m7.5 11 4.5 4.5 4.5-4.5" />
              <path d="M5 19.5h14" />
            </svg>
          </button>
          <button type="button" className="rq-copy rq-tool is-danger" onClick={() => press('delete')} disabled={busy} aria-label={`Delete ${whose}`} data-tip={`Delete ${whose}`}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M5 7.5h14" />
              <path d="M9.5 7.5V5.6a1.1 1.1 0 0 1 1.1-1.1h2.8a1.1 1.1 0 0 1 1.1 1.1v1.9" />
              <path d="m7 7.5.8 10.4a1.7 1.7 0 0 0 1.7 1.6h5a1.7 1.7 0 0 0 1.7-1.6L17 7.5" />
            </svg>
          </button>
        </>
      )}
      <p className="rq-data-trouble small" role="alert">{now.step === 'trouble' ? now.message : ''}</p>
    </div>
  )
}
