import { useCallback, useEffect, useRef, useState } from 'react'
import { getVoiceSettings, useVoiceSettings } from './settings'
import { speakable } from './speakable'
import { canBrowserListen, listenWithBrowser } from './stt/browserStt'
import { canRecord, recordAnswer } from './stt/micRecorder'
import { loadWhisper, transcribe, whisperStatus } from './stt/whisperClient'
import { styleFor } from './tone'
import { geminiState, prepareGemini, playGemini, probeGemini } from './tts/geminiTts'
import { stopPlayback } from './tts/player'

// One hook for the assistant's voice and ears.
// - Speaking: Gemini only. If it can't speak (not set up, offline, free allowance used up), the
//   message is simply shown as text; the chat says the voice is unavailable.
// - Listening: the browser's speech service (most accurate) or Whisper (private, on this laptop).

export const canSpeak = typeof window !== 'undefined' && typeof AudioContext !== 'undefined'
export const canListen = canBrowserListen || canRecord

/** The voice streams from the internet; a few seconds to start is normal (the typing dots cover it). */
const START_WAIT_MS = 9000

/** Options for one message. `keep`: it holds no personal details, so its audio may be kept on this laptop. */
export type SpeakOptions = { keep?: boolean }

/** Whisper sometimes "hears" sound effects in silence, like "[BLANK_AUDIO]" or "(music)". */
const cleanTranscript = (text: string) => text.replace(/\[[^\]]*\]|\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim()

/** While the free allowance is used up, try again every few minutes (it may have reset). */
const RETRY_LIMITED_MS = 5 * 60_000

/** Gemini can speak right now. */
const voiceAvailable = () => {
  const s = geminiState.get()
  if (s.limited && Date.now() - s.limitedAt > RETRY_LIMITED_MS) geminiState.set({ ...s, limited: false })
  const now = geminiState.get()
  return !!now.configured && !now.limited
}

export function useVoice() {
  const [listening, setListening] = useState(false)
  const [speaking, setSpeaking] = useState(false)
  const [interim, setInterim] = useState('')
  const [error, setError] = useState<string | null>(null)
  const run = useRef(0) // bumps on every new speech or stop, so stale audio is ignored
  const pendingDone = useRef<(() => void) | null>(null) // the current speech's "finished" callback
  const stopEars = useRef<(() => void) | null>(null)

  const hush = useCallback(() => {
    run.current++
    stopPlayback()
    setSpeaking(false)
    // Whoever was waiting for this speech to end gets told now, so nothing stays stuck.
    const done = pendingDone.current
    pendingDone.current = null
    done?.()
  }, [])

  /** Speak one message. `onStart` fires when the voice begins; `onDone` when it ends, or at once if it can't speak. */
  const speak = useCallback(
    async (texts: string[], onDone?: () => void, onStart?: () => void, options: SpeakOptions = {}) => {
      hush()
      const token = run.current
      const text = texts.join(' ').trim()
      let started = false
      const begin = () => {
        if (run.current !== token || started) return
        started = true
        setSpeaking(true)
        onStart?.()
      }
      const settle = () => {
        pendingDone.current = null
        onDone?.()
      }
      pendingDone.current = settle
      const finished = () => {
        if (run.current !== token) return
        setSpeaking(false)
        settle()
      }
      if (!text) return finished()
      if (geminiState.get().configured === null) await probeGemini()
      if (run.current !== token) return
      if (!voiceAvailable()) return finished() // shown as text only

      // One clip per message, so the voice can carry its feeling across the whole message.
      const settings = getVoiceSettings()
      const clip = prepareGemini(speakable(text), styleFor(text), settings.geminiVoice, !!options.keep)
      const result = await playGemini(clip, () => run.current === token, begin, START_WAIT_MS)
      if (result !== 'stopped') finished()
    },
    [hush],
  )

  /** Start preparing a message's audio before it is spoken, so it plays sooner. */
  const prepare = useCallback((text: string, options: SpeakOptions = {}) => {
    if (!voiceAvailable()) return
    prepareGemini(speakable(text), styleFor(text), getVoiceSettings().geminiVoice, !!options.keep)
  }, [])

  const stop = useCallback(() => stopEars.current?.(), [])

  const listen = useCallback(
    (onFinal: (text: string) => void) => {
      hush() // never listen to ourselves
      stopEars.current?.()
      setError(null)
      setInterim('')
      const settings = getVoiceSettings()

      if (settings.listen === 'browser' && canBrowserListen) {
        setListening(true)
        stopEars.current = listenWithBrowser({
          onInterim: setInterim,
          onFinal,
          onError: setError,
          onEnd: () => {
            setListening(false)
            setInterim('')
            stopEars.current = null
          },
        })
        return
      }

      // Private listening with Whisper.
      const status = whisperStatus.get()
      if (status.state !== 'ready') {
        loadWhisper()
        setError(
          status.state === 'loading'
            ? `Private listening is still downloading (${Math.round(status.progress * 100)}%). Please type for now.`
            : 'Private listening is getting ready. Please type for now, or try the microphone again in a moment.',
        )
        return
      }
      const recording = recordAnswer({ onSpeechStart: () => setInterim('Listening…') })
      setListening(true)
      stopEars.current = recording.stop
      recording.done
        .then(async (audio) => {
          stopEars.current = null
          if (!audio) return
          setInterim('Understanding…')
          const text = cleanTranscript(await transcribe(audio))
          if (text) onFinal(text)
          else setError('Sorry, I didn’t catch that. Please try again, or type.')
        })
        .catch(() => setError('Microphone access is blocked, or the recording failed. Allow the microphone, or type instead.'))
        .finally(() => {
          setListening(false)
          setInterim('')
        })
    },
    [hush],
  )

  // Stop everything when the screen goes away.
  useEffect(
    () => () => {
      run.current++
      stopPlayback()
      stopEars.current?.()
    },
    [],
  )

  return { listening, speaking, interim, error, listen, stop, speak, hush, prepare }
}

/** Check the voice is set up, and start downloading private listening if chosen, as soon as staff sign in. */
export function useVoicePreload() {
  const settings = useVoiceSettings()
  useEffect(() => {
    void probeGemini()
    if (settings.listen === 'whisper') loadWhisper()
  }, [settings.listen])
}
