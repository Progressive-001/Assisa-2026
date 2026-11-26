import { REFUSED_SHORT } from '../../features/voice/refusal'
import { useScrollLock } from '../../lib/smoothScroll'
import { canBrowserSpeak } from '../../features/voice/tts/browserVoice'
import { describeStatus, useStoreValue } from '../../features/voice/modelStatus'
import { setVoiceSettings, useVoiceSettings } from '../../features/voice/settings'
import { canBrowserListen } from '../../features/voice/stt/browserStt'
import { whisperStatus } from '../../features/voice/stt/whisperClient'
import { bankPrivacyMode } from '../../features/privacy/bankMode'
import { isResting, PROVIDER_NAMES, VOICES, voiceState, type Provider } from '../../features/voice/tts/cloudTts'

type Props = {
  onPreview: (text: string) => void
  onClose: () => void
  /** Staff only: open the side-by-side comparison of OpenAI voices. */
  onCompare?: () => void
}

const SAMPLE = 'Good morning. I’m Assisa, the bank’s digital assistant, and I’m here to make this easier.'

const ABOUT: Record<Provider, { title: string; tag: string; note: string }> = {
  openai: {
    title: 'OpenAI voice',
    tag: 'expressive · follows tone and accent · recommended',
    note: 'Paid per use (a few cents a conversation). Not used to train OpenAI’s models.',
  },
  gemini: {
    title: 'Google Gemini voice',
    tag: 'warm · expressive · free but limited',
    note: 'Free tier: only a few messages a day, and Google may use the text to improve its products.',
  },
}

// Voice settings for this laptop: which voice Assisa speaks with, and how it listens.
export default function VoiceSettings({ onPreview, onClose, onCompare }: Props) {
  useScrollLock()
  const settings = useVoiceSettings()
  const service = useStoreValue(voiceState)
  const whisper = useStoreValue(whisperStatus)

  // Who speaks while a cloud voice can't: the free voice (the browser's own), if it has one.
  const standIn = canBrowserSpeak ? 'The free voice on this laptop speaks until' : 'Messages show as text until'
  // A provider's state, in plain words.
  const statusOf = (p: Provider) => {
    if (service.configured === null) return 'Checking…'
    if (!service.configured[p]) return `Not set up: add ${p === 'openai' ? 'OPENAI_API_KEY' : 'GEMINI_API_KEY'} to apps/staff-app/.env.local, then restart the app.`
    if (isResting(p)) return p === 'openai' ? `${REFUSED_SHORT[service.refusal]} ${standIn} it’s tried again in a few minutes.` : `Free allowance used up for now. ${standIn} it resets.`
    if (service.mock) return 'Practice mode: a stand-in sound, no credit used.'
    return 'Ready.'
  }

  const chosen = settings.provider
  const ready = !!service.configured?.[chosen] && !isResting(chosen)
  const voiceKey = chosen === 'openai' ? 'openaiVoice' : 'geminiVoice'
  const openaiListening = !!service.configured?.openai
  // Bank Privacy Mode (features/privacy/bankMode.ts): listening and understanding stay on this
  // device whatever was chosen here before, and the server refuses anything else.
  const privacy = bankPrivacyMode()
  const PRIVATE_ONLY = 'Off in Bank Privacy Mode: a customer’s voice and words stay on this device.'

  return (
    <div className="vs" role="dialog" aria-label="Voice settings">
      <div className="vs-head">
        <b>Voice settings</b>
        <button type="button" className="vs-close" onClick={onClose} aria-label="Close voice settings">✕</button>
      </div>

      <fieldset className="vs-group">
        <legend>How Assisa sounds</legend>
        {(['openai', 'gemini'] as Provider[]).map((p) => (
          <label key={p} className={`vs-option${chosen === p ? ' is-on' : ''}${service.configured?.[p] === false ? ' is-off' : ''}`}>
            <input type="radio" name="speak" disabled={service.configured?.[p] === false} checked={chosen === p} onChange={() => setVoiceSettings({ provider: p })} />
            <span>
              <b>{ABOUT[p].title}</b> <em>{ABOUT[p].tag}</em>
              <small>{statusOf(p)} {ABOUT[p].note}</small>
            </span>
          </label>
        ))}
        <select
          className="vs-select"
          aria-label={`${PROVIDER_NAMES[chosen]} voice`}
          value={settings[voiceKey]}
          disabled={!service.configured?.[chosen]}
          onChange={(e) => setVoiceSettings({ [voiceKey]: e.target.value })}
        >
          {VOICES[chosen].map((v) => <option key={v.id} value={v.id}>{v.name}: {v.about}</option>)}
        </select>
        <div className="vs-actions">
          <button type="button" className="vs-preview" disabled={!ready} onClick={() => onPreview(SAMPLE)}>▶ Hear a sample</button>
          {onCompare && <button type="button" className="vs-preview" onClick={onCompare}>Compare voices…</button>}
        </div>
        <p className="vs-note">No fallback voice: if the chosen voice can’t speak, Assisa’s messages appear as text.</p>
      </fieldset>

      <fieldset className="vs-group">
        <legend>How Assisa listens</legend>
        <label className={`vs-option${!privacy && settings.listen === 'openai' ? ' is-on' : ''}${privacy || service.configured?.openai === false ? ' is-off' : ''}`}>
          <input type="radio" name="listen" disabled={privacy || service.configured?.openai === false} checked={!privacy && settings.listen === 'openai'} onChange={() => setVoiceSettings({ listen: 'openai' })} />
          <span>
            <b>OpenAI listening</b> <em>most accurate · knows local words · recommended</em>
            <small>
              {privacy
                ? PRIVATE_ONLY
                : openaiListening
                ? 'About half a US cent per minute. Hints for naira, POS, BVN, Ikoyi and similar words.'
                : 'Not set up: add OPENAI_API_KEY to apps/staff-app/.env.local. Until then the browser’s listening is used.'}
            </small>
          </span>
        </label>
        <label className={`vs-option${!privacy && settings.listen === 'browser' ? ' is-on' : ''}${!privacy && canBrowserListen ? '' : ' is-off'}`}>
          <input type="radio" name="listen" disabled={privacy || !canBrowserListen} checked={!privacy && settings.listen === 'browser'} onChange={() => setVoiceSettings({ listen: 'browser' })} />
          <span>
            <b>Browser listening</b> <em>free · fast</em>
            <small>{privacy ? PRIVATE_ONLY : canBrowserListen ? 'Audio goes to Google (Chrome) or Microsoft (Edge). Made-up details only.' : 'Not available in this browser. Use Chrome or Edge.'}</small>
          </span>
        </label>
        <label className={`vs-option${privacy || settings.listen === 'whisper' ? ' is-on' : ''}`}>
          <input type="radio" name="listen" checked={privacy || settings.listen === 'whisper'} onChange={() => setVoiceSettings({ listen: 'whisper' })} />
          <span>
            <b>Private listening</b> (Whisper) <em>audio stays on this laptop · slower · English only</em>
            <small>
              {privacy && whisper.state === 'error'
                ? 'Not on this server yet, so customers type or tap for now. See the README, “Bank Privacy Mode”, for the one-time step.'
                : describeStatus(whisper, 'Ready')}
            </small>
          </span>
        </label>
      </fieldset>

      <fieldset className="vs-group">
        <legend>How Assisa understands</legend>
        <label className={`vs-option${!privacy && settings.understand === 'ai' ? ' is-on' : ''}${privacy || service.configured?.openai === false ? ' is-off' : ''}`}>
          <input type="radio" name="understand" disabled={privacy || service.configured?.openai === false} checked={!privacy && settings.understand === 'ai'} onChange={() => setVoiceSettings({ understand: 'ai' })} />
          <span>
            <b>Full understanding</b> <em>understands any sentence · recommended</em>
            <small>
              {privacy
                ? PRIVATE_ONLY
                : service.configured?.openai === false
                ? 'Not set up: add OPENAI_API_KEY to apps/staff-app/.env.local. Until then Assisa uses her own rules.'
                : 'An OpenAI model reads each message in context. Assisa still checks every value and writes every reply. Roughly 1 to 4 US cents a conversation.'}
            </small>
          </span>
        </label>
        <label className={`vs-option${privacy || settings.understand === 'rules' ? ' is-on' : ''}`}>
          <input type="radio" name="understand" checked={privacy || settings.understand === 'rules'} onChange={() => setVoiceSettings({ understand: 'rules' })} />
          <span>
            <b>Assisa’s own rules</b> <em>free · on this laptop</em>
            <small>Understands common ways of saying things. Also used whenever full understanding is unavailable.</small>
          </span>
        </label>
      </fieldset>

      <p className="vs-note">Nothing about the customer is stored. Standard lines (greeting, questions) are kept on this laptop so they don’t cost anything again.</p>
    </div>
  )
}
