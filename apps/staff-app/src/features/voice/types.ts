/** Which engine speaks: Gemini (premium, expressive, online), the browser's own voice, or Kokoro (private, on this laptop). */
export type SpeakEngine = 'gemini' | 'browser' | 'kokoro'

/** Which engine listens: the browser's speech service (most accurate) or Whisper (private, on this laptop). */
export type ListenEngine = 'browser' | 'whisper'

export type VoiceSettings = {
  /** Read the assistant's messages aloud. */
  sound: boolean
  speak: SpeakEngine
  geminiVoice: string
  kokoroVoice: string
  browserVoice: string
  listen: ListenEngine
}

/** Download/start-up state of an on-device model. */
export type ModelStatus =
  | { state: 'idle' }
  | { state: 'loading'; progress: number }
  | { state: 'ready' }
  | { state: 'error'; message: string }
