// Listening with the browser's built-in speech service: free, the most accurate for Nigerian
// English, and fast. Chrome and Edge send the audio to Google / Microsoft, so it is for demos with
// made-up details only, unless the bank approves it (PRD v1.2 §9, §11).

import { setSoundUse } from '../audioSession'

type Recognition = {
  lang: string
  interimResults: boolean
  continuous: boolean
  maxAlternatives: number
  start: () => void
  stop: () => void
  abort: () => void
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null
  onend: (() => void) | null
  onerror: ((e: { error: string }) => void) | null
}
type RecognitionCtor = new () => Recognition

const Ctor: RecognitionCtor | undefined =
  typeof window === 'undefined'
    ? undefined
    : ((window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor }).SpeechRecognition ??
      (window as unknown as { webkitSpeechRecognition?: RecognitionCtor }).webkitSpeechRecognition)

export const canBrowserListen = !!Ctor

export type ListenCallbacks = {
  onInterim: (text: string) => void
  onFinal: (text: string) => void
  onError: (message: string) => void
  onEnd: () => void
}

/** Listen for one answer. It ends by itself after a pause. Returns a function that stops early. */
export function listenWithBrowser(cb: ListenCallbacks): () => void {
  if (!Ctor) {
    cb.onError('Listening isn’t available on this device. Please type your answer.')
    cb.onEnd()
    return () => {}
  }
  const r = new Ctor()
  r.lang = 'en-NG'
  r.interimResults = true
  r.continuous = false
  r.maxAlternatives = 1
  let finalText = ''
  r.onresult = (e) => {
    let live = ''
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const res = e.results[i]
      if (res.isFinal) finalText += res[0].transcript
      else live += res[0].transcript
    }
    cb.onInterim(finalText + live)
  }
  r.onerror = (e) => {
    if (e.error === 'not-allowed' || e.error === 'service-not-allowed') cb.onError('Microphone access is blocked. Allow it in the browser, or type instead.')
    else if (e.error !== 'no-speech' && e.error !== 'aborted') cb.onError('I couldn’t hear that just now. Tap the microphone to try again, or type your answer.')
  }
  r.onend = () => {
    // Listening is over: her voice plays through the silent switch again (audioSession.ts).
    setSoundUse('speaking')
    if (finalText.trim()) cb.onFinal(finalText.trim())
    cb.onEnd()
  }
  // The microphone is about to open: an iPhone records and plays together its own way.
  setSoundUse('listening')
  try {
    r.start()
  } catch {
    setSoundUse('speaking')
    cb.onEnd()
  }
  return () => r.stop()
}
