import { useStore } from '../../app/store'

// Whether the console's requests are saved: a quiet line in the sidebar, and a calm banner when
// they can't be (what was entered stays on screen and is saved as soon as it can be).

const LABEL = { off: '', loading: 'Loading requests…', saving: 'Saving…', saved: 'All changes saved', waiting: 'Not saved yet', refused: 'A change wasn’t saved' }

export function SaveIndicator() {
  const { saving } = useStore()
  if (saving.state === 'off') return null
  const where = saving.storage === 'memory' ? 'Kept until the server restarts' : saving.storage === 'shared' ? 'Kept on the server' : ''
  return (
    <p className={`save-state is-${saving.state}`} role="status" aria-live="polite">
      <i aria-hidden="true" />
      <span>
        {LABEL[saving.state]}
        {saving.state === 'saved' && where && <small>{where}</small>}
      </span>
    </p>
  )
}

export function SaveBanner() {
  const { saving, retrySave } = useStore()
  if (saving.state !== 'waiting' && saving.state !== 'refused') return null
  return (
    <div className={`save-bar is-${saving.state}`} role="alert">
      <p>
        <b>{saving.state === 'waiting' ? 'Not saved yet.' : 'Not saved.'}</b> {saving.message}
        {saving.state === 'waiting' && ' Trying again by itself.'}
      </p>
      <button type="button" className="ghost small-btn" onClick={retrySave}>Try again now</button>
    </div>
  )
}

/** A calm line while the server can't check the sign-in: nothing is lost, and Assisa is asking again. */
export function ReconnectNote() {
  const { reconnecting } = useStore()
  if (!reconnecting) return null
  return (
    <div className="save-bar is-reconnecting" role="status" aria-live="polite">
      <p>
        <b>Reconnecting…</b> Your work is still here. Assisa is checking your sign-in again.
      </p>
    </div>
  )
}
