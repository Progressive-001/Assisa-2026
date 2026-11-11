import { useStoreValue } from '../../features/voice/modelStatus'
import { useVoiceSettings } from '../../features/voice/settings'
import { canUse, isResting, PROVIDER_NAMES, voiceState } from '../../features/voice/tts/cloudTts'
import { canBrowserSpeak } from '../../features/voice/tts/browserVoice'
import { listeningPause, REFUSED_SHORT } from '../../features/voice/refusal'
import { useAIStatus } from '../../features/assistant/interpret'

/**
 * For staff only: trouble with the services behind the conversation (voice, listening, AI
 * understanding), and why. The customer never sees this: if the voice pauses, Assisa's messages
 * simply appear as text, and she carries on with her own rules. Shows nothing when all is well.
 */
export default function ServiceStatus() {
  const service = useStoreValue(voiceState)
  const listening = useStoreValue(listeningPause)
  const settings = useVoiceSettings()
  const ai = useAIStatus()
  const p = settings.provider

  const lines: string[] = []
  if (settings.sound && service.configured) {
    // Who speaks instead: the other cloud voice, the free voice (the browser's own), or nobody.
    const other = p === 'openai' ? 'gemini' : 'openai'
    const instead = canUse(other) ? `the ${PROVIDER_NAMES[other]} voice speaks instead` : canBrowserSpeak ? 'the free voice (this browser’s own) speaks instead' : 'messages show as text'
    if (!service.configured[p]) lines.push(`Voice: the ${PROVIDER_NAMES[p]} voice isn’t set up on this laptop, so ${instead}.`)
    else if (isResting(p)) lines.push(`Voice: ${p === 'openai' ? REFUSED_SHORT[service.refusal] : 'the free allowance is used up for now.'} Until it’s tried again in a few minutes, ${instead}.`)
    else if (service.lastFailed) lines.push(`Voice: couldn’t reach the voice service for the last message, so ${canBrowserSpeak ? 'the free voice said it' : 'it showed as text'}.`)
  }
  if (listening) {
    lines.push(`Listening: ${listening === 'not-set-up' ? 'OpenAI listening isn’t set up.' : REFUSED_SHORT[listening]} The browser’s listening stands in.`)
  }
  if (settings.understand === 'ai' && ai.state === 'failed') {
    lines.push(ai.detail?.includes('Guest limit') ? 'Full understanding: the demo’s hourly limit was reached; Assisa is using her own rules.' : `Full understanding failed (${ai.detail}); Assisa is using her own rules.`)
  }
  if (!lines.length) return null
  return (
    <div className="sp-line service-status" role="status">
      {lines.map((line) => <p key={line}>{line}</p>)}
    </div>
  )
}
