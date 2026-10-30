/** Which engine listens: the browser's speech service (most accurate) or Whisper (private, on this laptop). */
export type ListenEngine = 'browser' | 'whisper'

export type VoiceSettings = {
  /** Read the assistant's messages aloud (always with the premium voice, Gemini). */
  sound: boolean
  /** Which Gemini voice speaks. */
  geminiVoice: string
  listen: ListenEngine
}

/** Download/start-up state of an on-device model. */
export type ModelStatus =
  | { state: 'idle' }
  | { state: 'loading'; progress: number }
  | { state: 'ready' }
  | { state: 'error'; message: string }
