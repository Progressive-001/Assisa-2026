import { describeStatus, useStoreValue } from '../../features/voice/modelStatus'
import { setVoiceSettings, useVoiceSettings } from '../../features/voice/settings'
import { canBrowserListen } from '../../features/voice/stt/browserStt'
import { whisperStatus } from '../../features/voice/stt/whisperClient'
import { browserVoiceLabel, isNaturalVoice, resolveBrowserVoice, useBrowserVoices } from '../../features/voice/tts/browserTts'
import { gpuAvailable } from '../../features/voice/gpu'
import { GEMINI_VOICES, geminiState } from '../../features/voice/tts/geminiTts'
import { kokoroSpeed, kokoroStatus } from '../../features/voice/tts/kokoroClient'
import { KOKORO_VOICES } from '../../features/voice/tts/kokoroVoices'

type Props = {
  onPreview: (text: string) => void
  onClose: () => void
}

const SAMPLE = 'Good morning, and welcome. I’m Assisa, and I’m here to help you with your complaint.'

// Voice settings for this laptop: how the assistant sounds and how it listens.
export default function VoiceSettings({ onPreview, onClose }: Props) {
  const settings = useVoiceSettings()
  const kokoro = useStoreValue(kokoroStatus)
  const speed = useStoreValue(kokoroSpeed)
  const gpu = useStoreValue(gpuAvailable)
  const whisper = useStoreValue(whisperStatus)
  const premium = useStoreValue(geminiState)
  const browserVoices = useBrowserVoices()
  const hasNatural = browserVoices.some(isNaturalVoice)
  const hasNigerian = browserVoices.some((v) => isNaturalVoice(v) && v.lang === 'en-NG')
  // Recomputed whenever the voice list loads, so the menu and the "now speaking" line agree.
  const browserVoice = browserVoices.length ? resolveBrowserVoice(settings.browserVoice) : undefined
  const kokoroUsable = kokoro.state === 'ready' && speed.slowCount < 2

  // What to tell staff about the natural voice on this laptop.
  const kokoroNote = (() => {
    if (kokoro.state === 'loading') return `${describeStatus(kokoro)} · the browser voice speaks until then`
    if (kokoro.state !== 'ready') return gpu === false ? `${describeStatus(kokoro)} · no usable graphics card, so it will be slow here` : describeStatus(kokoro)
    if (speed.slowCount >= 2) return 'Too slow on this laptop for a live conversation: the browser voice is used instead. It needs a graphics card.'
    if (speed.lastMs !== null) return `Ready · about ${(speed.lastMs / 1000).toFixed(1)}s a sentence (${speed.device === 'gpu' ? 'graphics card' : 'processor'})`
    return speed.device === 'gpu' ? 'Ready · using the graphics card' : 'Ready · using the processor (may be slow)'
  })()

  // Exactly which voice the customer hears right now, including any fallback.
  const browserName = browserVoice ? browserVoiceLabel(browserVoice) : 'the browser voice'
  const premiumName = GEMINI_VOICES.find((v) => v.id === settings.geminiVoice)?.name ?? settings.geminiVoice
  const premiumNote = (() => {
    if (premium.configured === null) return 'Checking…'
    if (!premium.configured) return 'Not set up yet: add GEMINI_API_KEY to apps/staff-app/.env.local, then restart the app.'
    if (premium.limited) return 'Free allowance used up for now: the browser voice speaks until it resets.'
    const start = premium.lastStartMs !== null ? ` · last message started in ${(premium.lastStartMs / 1000).toFixed(1)}s` : ''
    return `Ready${start}. Free tier: Google may use the text to improve its products, so made-up details only.`
  })()
  const nowSpeaking =
    settings.speak === 'gemini'
      ? premium.configured && !premium.limited
        ? `${premiumName} (premium, expressive)`
        : `${browserName}, until the premium voice is ${premium.configured ? 'available again' : 'set up'}`
      : settings.speak === 'browser'
      ? browserName
      : kokoroUsable
        ? `${KOKORO_VOICES.find((v) => v.id === settings.kokoroVoice)?.name ?? 'Kokoro'} (private, on this laptop)`
        : `${browserName}, until the private voice is ${kokoro.state === 'ready' ? 'fast enough' : 'ready'}`

  return (
    <div className="vs" role="dialog" aria-label="Voice settings">
      <div className="vs-head">
        <b>Voice settings</b>
        <button type="button" className="vs-close" onClick={onClose} aria-label="Close voice settings">✕</button>
      </div>

      <p className="vs-now" aria-live="polite">
        Now speaking with: <b>{nowSpeaking}</b>
      </p>

      <fieldset className="vs-group">
        <legend>How Assisa sounds</legend>
        <label className={`vs-option${settings.speak === 'gemini' ? ' is-on' : ''}${premium.configured === false ? ' is-off' : ''}`}>
          <input type="radio" name="speak" disabled={premium.configured === false} checked={settings.speak === 'gemini'} onChange={() => setVoiceSettings({ speak: 'gemini' })} />
          <span>
            <b>Premium human voice</b> (Gemini) <em>warm · expressive · recommended</em>
            <small>{premiumNote}</small>
          </span>
        </label>
        {settings.speak === 'gemini' && premium.configured && (
          <select className="vs-select" aria-label="Premium voice" value={settings.geminiVoice} onChange={(e) => setVoiceSettings({ geminiVoice: e.target.value })}>
            {GEMINI_VOICES.map((v) => <option key={v.id} value={v.id}>{v.name}: {v.about}</option>)}
          </select>
        )}
        <label className={`vs-option${settings.speak === 'browser' ? ' is-on' : ''}`}>
          <input type="radio" name="speak" checked={settings.speak === 'browser'} onChange={() => setVoiceSettings({ speak: 'browser' })} />
          <span>
            {hasNatural ? (
              <>
                <b>Natural voice from this browser</b> <em>instant · no download</em>
                <small>
                  {hasNigerian ? 'Includes Nigerian English voices (Ezinne, Abeo). ' : ''}
                  Spoken by Microsoft’s online service, so the text is sent there. Made-up details only.
                </small>
              </>
            ) : (
              <>
                <b>Browser voice</b> <em>no download</em>
                <small>This browser only has basic voices. For a natural Nigerian voice, open Assisa in Microsoft Edge.</small>
              </>
            )}
          </span>
        </label>
        {settings.speak === 'browser' && browserVoices.length > 0 && (
          <select className="vs-select" aria-label="Browser voice" value={browserVoice?.name ?? ''} onChange={(e) => setVoiceSettings({ browserVoice: e.target.value })}>
            {browserVoices.map((v) => <option key={v.name} value={v.name}>{browserVoiceLabel(v)}</option>)}
          </select>
        )}
        <label className={`vs-option${settings.speak === 'kokoro' ? ' is-on' : ''}`}>
          <input type="radio" name="speak" checked={settings.speak === 'kokoro'} onChange={() => setVoiceSettings({ speak: 'kokoro' })} />
          <span>
            <b>Private voice on this laptop</b> (Kokoro) <em>nothing leaves the laptop · needs a strong graphics card</em>
            <small>{kokoroNote}</small>
          </span>
        </label>
        {settings.speak === 'kokoro' && (
          <select className="vs-select" aria-label="Private voice" value={settings.kokoroVoice} onChange={(e) => setVoiceSettings({ kokoroVoice: e.target.value })}>
            {KOKORO_VOICES.map((v) => <option key={v.id} value={v.id}>{v.name}: {v.about}</option>)}
          </select>
        )}
        <button type="button" className="vs-preview" onClick={() => onPreview(SAMPLE)}>▶ Hear a sample</button>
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
