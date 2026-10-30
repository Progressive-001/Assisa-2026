import { describeStatus, useStoreValue } from '../../features/voice/modelStatus'
import { setVoiceSettings, useVoiceSettings } from '../../features/voice/settings'
import { canBrowserListen } from '../../features/voice/stt/browserStt'
import { whisperStatus } from '../../features/voice/stt/whisperClient'
import { browserVoiceLabel, useBrowserVoices } from '../../features/voice/tts/browserTts'
import { gpuAvailable } from '../../features/voice/gpu'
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
  const browserVoices = useBrowserVoices()

  // What to tell staff about the natural voice on this laptop.
  const kokoroNote = (() => {
    if (kokoro.state === 'loading') return `${describeStatus(kokoro)} · the browser voice speaks until then`
    if (kokoro.state !== 'ready') return gpu === false ? `${describeStatus(kokoro)} · no usable graphics card, so it will be slow here` : describeStatus(kokoro)
    if (speed.slowCount >= 2) return 'Too slow on this laptop for a live conversation: the browser voice is used instead. It needs a graphics card.'
    if (speed.lastMs !== null) return `Ready · about ${(speed.lastMs / 1000).toFixed(1)}s a sentence (${speed.device === 'gpu' ? 'graphics card' : 'processor'})`
    return speed.device === 'gpu' ? 'Ready · using the graphics card' : 'Ready · using the processor (may be slow)'
  })()

  return (
    <div className="vs" role="dialog" aria-label="Voice settings">
      <div className="vs-head">
        <b>Voice settings</b>
        <button type="button" className="vs-close" onClick={onClose} aria-label="Close voice settings">✕</button>
      </div>

      <fieldset className="vs-group">
        <legend>How Assisa sounds</legend>
        <label className={`vs-option${settings.speak === 'kokoro' ? ' is-on' : ''}`}>
          <input type="radio" name="speak" checked={settings.speak === 'kokoro'} onChange={() => setVoiceSettings({ speak: 'kokoro' })} />
          <span>
            <b>Natural voice</b> (Kokoro) <em>free · runs on this laptop</em>
            <small>{kokoroNote}</small>
          </span>
        </label>
        {settings.speak === 'kokoro' && (
          <select className="vs-select" aria-label="Natural voice" value={settings.kokoroVoice} onChange={(e) => setVoiceSettings({ kokoroVoice: e.target.value })}>
            {KOKORO_VOICES.map((v) => <option key={v.id} value={v.id}>{v.name}: {v.about}</option>)}
          </select>
        )}
        <label className={`vs-option${settings.speak === 'browser' ? ' is-on' : ''}`}>
          <input type="radio" name="speak" checked={settings.speak === 'browser'} onChange={() => setVoiceSettings({ speak: 'browser' })} />
          <span>
            <b>Browser voice</b> <em>no download</em>
            <small>Sounds best in Microsoft Edge, which has free natural voices.</small>
          </span>
        </label>
        {settings.speak === 'browser' && browserVoices.length > 0 && (
          <select className="vs-select" aria-label="Browser voice" value={settings.browserVoice || browserVoices[0].name} onChange={(e) => setVoiceSettings({ browserVoice: e.target.value })}>
            {browserVoices.map((v) => <option key={v.name} value={v.name}>{browserVoiceLabel(v)}</option>)}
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
