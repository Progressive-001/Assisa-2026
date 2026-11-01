import type { Provider } from './tts/cloudTts'

/** Which engine listens: OpenAI (accurate, paid), the browser's speech service, or Whisper (private, on this laptop). */
export type ListenEngine = 'openai' | 'browser' | 'whisper'

export type VoiceSettings = {
  /** Read the assistant's messages aloud. */
  sound: boolean
  /** Which service's voice speaks. There is no fallback voice: if it can't speak, messages show as text. */
  provider: Provider
  openaiVoice: string
  geminiVoice: string
  listen: ListenEngine
  /** How Assisa understands what the customer says: the AI (OpenAI) with her rules as a check, or her rules alone (free). */
  understand: 'ai' | 'rules'
}

/** Download/start-up state of an on-device model. */
export type ModelStatus =
  | { state: 'idle' }
  | { state: 'loading'; progress: number }
  | { state: 'ready' }
  | { state: 'error'; message: string }
