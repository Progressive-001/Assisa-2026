import { useStoreValue } from '../../features/voice/modelStatus'
import { useVoiceSettings } from '../../features/voice/settings'
import { focusStatus, relearnVoice } from '../../features/voice/focus/session'

const times = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/**
 * For staff: how Assisa's listening is focusing on the customer. Counts only, never what was said.
 * The customer's voice is remembered for this conversation only, in this browser's memory.
 */
export default function ListeningFocus({ unclear }: { /** Times Assisa asked the customer to repeat. */ unclear: number }) {
  const status = useStoreValue(focusStatus)
  const { listen } = useVoiceSettings()

  if (listen === 'browser') {
    return <p className="sp-line focus-line">Listening: the browser’s speech service hears every voice. For listening that focuses on the customer, choose OpenAI or private listening in Voice settings.</p>
  }
  const notes = [
    status.ignored ? times(status.ignored, 'other voice left out', 'other voices left out') : '',
    status.echoes ? times(status.echoes, 'echo of Assisa ignored', 'echoes of Assisa ignored') : '',
    unclear ? times(unclear, 'repeat asked for', 'repeats asked for') : '',
  ].filter(Boolean)

  return (
    <p className="sp-line focus-line" role="status">
      <span className={`focus-dot${status.learned ? ' is-on' : ''}`} aria-hidden="true" />
      {status.learned ? 'Listening is focused on the customer’s voice.' : 'Listening is learning the customer’s voice from their first answers.'}
      {notes.length > 0 && <span className="muted"> {notes.join(' · ')}.</span>}
      {status.learned && (
        <>
          {' '}
          <button type="button" className="ghost focus-relearn" onClick={relearnVoice} title="Someone else is answering for the customer now">Learn the voice again</button>
        </>
      )}
    </p>
  )
}
