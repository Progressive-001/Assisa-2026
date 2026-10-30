import { describeStatus, useStoreValue } from '../../features/voice/modelStatus'
import { setVoiceSettings, useVoiceSettings } from '../../features/voice/settings'
import { canBrowserListen } from '../../features/voice/stt/browserStt'
import { whisperStatus } from '../../features/voice/stt/whisperClient'
import { GEMINI_VOICES, geminiState } from '../../features/voice/tts/geminiTts'

type Props = {
  onPreview: (text: string) => void
  onClose: () => void
}

const SAMPLE = 'Good morning, and welcome. I’m Assisa, and I’m here to help you with your complaint.'

// Voice settings for this laptop: which voice Assisa speaks with, and how it listens.
export default function VoiceSettings({ onPreview, onClose }: Props) {
  const settings = useVoiceSettings()
  const premium = useStoreValue(geminiState)
  const whisper = useStoreValue(whisperStatus)

  // The voice's state, in plain words.
  const status = (() => {
    if (premium.configured === null) return 'Checking the voice service…'
    if (!premium.configured) return 'Not set up yet: add GEMINI_API_KEY to apps/staff-app/.env.local, then restart the app. Until then, messages are shown as text only.'
    if (premium.limited) return 'Resting: the free allowance is used up for now. Messages are shown as text only until it resets.'
    if (premium.lastFailed) return 'Couldn’t reach the voice service just now (check the internet). The last message was shown as text only.'
    const start = premium.lastStartMs !== null ? ` Last message started in ${(premium.lastStartMs / 1000).toFixed(1)}s.` : ''
    return `Ready.${start}`
  })()
  const ready = !!premium.configured && !premium.limited

  return (
    <div className="vs" role="dialog" aria-label="Voice settings">
      <div className="vs-head">
        <b>Voice settings</b>
        <button type="button" className="vs-close" onClick={onClose} aria-label="Close voice settings">✕</button>
      </div>

      <fieldset className="vs-group">
        <legend>How Assisa sounds</legend>
        <p className={`vs-now${ready ? '' : ' is-warn'}`} aria-live="polite">
          <b>Premium human voice</b> (Google Gemini): warm and expressive.
          <br />
          {status}
        </p>
        <select
          className="vs-select"
          aria-label="Voice"
          value={settings.geminiVoice}
          disabled={!premium.configured}
          onChange={(e) => setVoiceSettings({ geminiVoice: e.target.value })}
        >
          {GEMINI_VOICES.map((v) => <option key={v.id} value={v.id}>{v.name}: {v.about}</option>)}
        </select>
        <button type="button" className="vs-preview" disabled={!ready} onClick={() => onPreview(SAMPLE)}>▶ Hear a sample</button>
        <p className="vs-note">Free tier: Google may use the text to improve its products, so use made-up details only.</p>
      </fieldset>

      <fieldset className="vs-group">
        <legend>How Assisa listens</legend>
        <label className={`vs-option${settings.listen === 'browser' ? ' is-on' : ''}${canBrowserListen ? '' : ' is-off'}`}>
          <input type="radio" name="listen" disabled={!canBrowserListen} checked={settings.listen === 'browser'} onChange={() => setVoiceSettings({ listen: 'browser' })} />
          <span>
            <b>Browser listening</b> <em>most accurate · fastest</em>
            <small>{canBrowserListen ? 'Audio goes to Google (Chrome) or Microsoft (Edge). Made-up details only.' : 'Not available in this browser. Use Chrome or Edge.'}</small>
          </span>
        </label>
        <label className={`vs-option${settings.listen === 'whisper' ? ' is-on' : ''}`}>
          <input type="radio" name="listen" checked={settings.listen === 'whisper'} onChange={() => setVoiceSettings({ listen: 'whisper' })} />
          <span>
            <b>Private listening</b> (Whisper) <em>audio stays on this laptop · a little slower</em>
            <small>{describeStatus(whisper, 'Ready')}</small>
          </span>
        </label>
      </fieldset>

      <p className="vs-note">Downloads happen once and are kept by the browser. Nothing about the customer is stored.</p>
    </div>
  )
}
