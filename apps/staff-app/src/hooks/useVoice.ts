import { useCallback, useEffect, useRef, useState } from 'react'
import { speakable } from '../lib/speech'

// The browser's built-in speech: free, no key. Chrome and Edge send the audio to their own
// speech service, so this is for demos with synthetic data only (the screen says so).
// A pilot needs a bank-approved speech service instead (PRD v1.2 §9, §11).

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

export const canListen = !!Ctor
export const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window

/** How natural a voice sounds, best first. Neural "Natural"/"Online" voices (free in Edge) beat the old robotic ones. */
function score(v: SpeechSynthesisVoice) {
  const natural = /natural|online|neural/i.test(v.name) ? 100 : /google/i.test(v.name) ? 40 : 0
  const accent = v.lang === 'en-NG' ? 50 : v.lang === 'en-GB' ? 20 : v.lang === 'en-ZA' || v.lang === 'en-KE' ? 15 : v.lang === 'en-US' ? 10 : 0
  return natural + accent
}

/** English voices this browser offers, most natural first. Incomplete entries (a known Edge glitch) are skipped. */
export function englishVoices(): SpeechSynthesisVoice[] {
  if (!canSpeak) return []
  return window.speechSynthesis
    .getVoices()
    .filter((v) => v && typeof v.name === 'string' && typeof v.lang === 'string' && v.lang.toLowerCase().startsWith('en'))
    .sort((a, b) => score(b) - score(a))
}

/** The browser loads its voice list a moment after the page opens. */
export function useVoiceList() {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>(() => englishVoices())
  useEffect(() => {
    if (!canSpeak) return
    const update = () => setVoices(englishVoices())
    window.speechSynthesis.addEventListener('voiceschanged', update)
    update()
    return () => window.speechSynthesis.removeEventListener('voiceschanged', update)
  }, [])
  return voices
}

/** Wait (briefly) for the voice list, so the very first message isn't spoken by a fallback voice or lost. */
function voicesReady(): Promise<void> {
  if (!canSpeak || window.speechSynthesis.getVoices().length) return Promise.resolve()
  return new Promise((resolve) => {
    const done = () => {
      window.speechSynthesis.removeEventListener('voiceschanged', done)
      resolve()
    }
    window.speechSynthesis.addEventListener('voiceschanged', done)
    window.setTimeout(done, 1500)
  })
}

export function useVoice(voiceName?: string) {
  const [listening, setListening] = useState(false)
  const [speaking, setSpeaking] = useState(false)
  const [interim, setInterim] = useState('')
  const [error, setError] = useState<string | null>(null)
  const rec = useRef<Recognition | null>(null)

  const stop = useCallback(() => {
    rec.current?.stop()
  }, [])

  const listen = useCallback((onFinal: (text: string) => void) => {
    if (!Ctor) return
    window.speechSynthesis?.cancel() // never listen to ourselves
    rec.current?.abort()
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
      setInterim(finalText + live)
    }
    r.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') setError('Microphone access is blocked. Allow it in the browser, or type instead.')
      else if (e.error === 'network') setError('The browser’s speech service could not be reached. Type instead.')
      else if (e.error !== 'no-speech' && e.error !== 'aborted') setError(`Voice error: ${e.error}. Type instead.`)
    }
    r.onend = () => {
      setListening(false)
      setInterim('')
      rec.current = null
      if (finalText.trim()) onFinal(finalText.trim())
    }
    setError(null)
    setInterim('')
    rec.current = r
    try {
      r.start()
      setListening(true)
    } catch {
      setListening(false)
    }
  }, [])

  // The chosen voice, read when speaking (so changing it doesn't recreate `speak`).
  const chosen = useRef(voiceName)
  useEffect(() => {
    chosen.current = voiceName
  }, [voiceName])

  const speak = useCallback(async (texts: string[], onDone?: () => void) => {
    if (!canSpeak || !texts.length) {
      onDone?.()
      return
    }
    const synth = window.speechSynthesis
    synth.cancel()
    await voicesReady()
    const voices = englishVoices()
    const voice = voices.find((v) => v.name === chosen.current) ?? voices[0]
    const natural = !!voice && /natural|online|neural/i.test(voice.name)
    // One utterance per sentence: natural pauses, and Chrome's voices don't cut off long messages.
    const sentences = texts.flatMap((t) => speakable(t).match(/[^.?!]+[.?!]+["”’)]*\s*|[^.?!]+$/g) ?? [t]).map((s) => s.trim()).filter(Boolean)
    // Speaking straight after cancel() is sometimes dropped by Chrome; a short pause avoids it.
    await new Promise((r) => window.setTimeout(r, 60))
    sentences.forEach((sentence, i) => {
      const u = new SpeechSynthesisUtterance(sentence)
      if (voice) u.voice = voice
      u.lang = voice?.lang ?? 'en-GB'
      u.rate = natural ? 1 : 0.95
      u.pitch = 1
      if (i === 0) u.onstart = () => setSpeaking(true)
      if (i === sentences.length - 1) {
        u.onend = () => {
          setSpeaking(false)
          onDone?.()
        }
        u.onerror = () => setSpeaking(false)
      }
      synth.speak(u)
    })
  }, [])

  const hush = useCallback(() => {
    if (canSpeak) window.speechSynthesis.cancel()
    setSpeaking(false)
  }, [])

  // Stop everything when the screen goes away.
  useEffect(
    () => () => {
      rec.current?.abort()
      if (canSpeak) window.speechSynthesis.cancel()
    },
    [],
  )

  return { listening, speaking, interim, error, listen, stop, speak, hush }
}
