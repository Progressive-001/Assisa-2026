/** Which engine speaks: Kokoro (natural, runs on this laptop) or the browser's built-in voice. */
export type SpeakEngine = 'kokoro' | 'browser'

/** Which engine listens: the browser's speech service (most accurate) or Whisper (private, on this laptop). */
export type ListenEngine = 'browser' | 'whisper'

export type VoiceSettings = {
  /** Read the assistant's messages aloud. */
  sound: boolean
  speak: SpeakEngine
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
