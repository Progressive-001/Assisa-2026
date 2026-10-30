import { useCallback, useEffect, useRef, useState } from 'react'
import { probeGpu } from './gpu'
import { getVoiceSettings, useVoiceSettings } from './settings'
import { speakable } from './speakable'
import { canBrowserListen, listenWithBrowser } from './stt/browserStt'
import { canRecord, recordAnswer } from './stt/micRecorder'
import { loadWhisper, transcribe, whisperStatus } from './stt/whisperClient'
import { canBrowserSpeak, speakWithBrowser, stopBrowserSpeech } from './tts/browserTts'
import { geminiState, prepareGemini, playGemini, probeGemini } from './tts/geminiTts'
import { cancelAll, generate, kokoroStatus, loadKokoro, noteSlow } from './tts/kokoroClient'
import { styleFor } from './tone'
import { playChunk, stopPlayback } from './tts/player'

// One hook for the assistant's voice and ears. Which engines it uses comes from the voice settings:
// - speaking: Kokoro (natural, on this laptop) or the browser's voice. While Kokoro downloads, the
//   browser's voice fills in, so the assistant is never silent.
// - listening: the browser's speech service (most accurate) or Whisper (private, on this laptop).

export const canSpeak = canBrowserSpeak || typeof AudioContext !== 'undefined'
export const canListen = canBrowserListen || canRecord

/** One sentence at a time: natural pauses, and long messages are never cut off. */
const sentencesOf = (texts: string[]) =>
  texts
    .flatMap((t) => speakable(t).match(/[^.?!]+[.?!]+["”’)]*\s*|[^.?!]+$/g) ?? [t])
    .map((s) => s.trim())
    .filter(Boolean)

/** If the private voice can't produce the first sentence within this time, the browser voice says the message instead. */
const SLOW_MS = 3500
/** The premium voice streams from the internet; a few seconds to start is normal (the typing dots cover it). */
const PREMIUM_WAIT_MS = 9000

/** Options for one message. `keep`: it holds no personal details, so its audio may be kept on this laptop. */
export type SpeakOptions = { keep?: boolean }

/** Whisper sometimes "hears" sound effects in silence, like "[BLANK_AUDIO]" or "(music)". */
const cleanTranscript = (text: string) => text.replace(/\[[^\]]*\]|\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim()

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
    cancelAll()
    stopBrowserSpeech()
    setSpeaking(false)
    // Whoever was waiting for this speech to end gets told now, so nothing stays stuck.
    const done = pendingDone.current
    pendingDone.current = null
    done?.()
  }, [])

  const speak = useCallback(
    async (texts: string[], onDone?: () => void, onStart?: () => void, options: SpeakOptions = {}) => {
      hush()
      const token = run.current
      const sentences = sentencesOf(texts)
      const settings = getVoiceSettings()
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
      if (!sentences.length) return finished()

      if (settings.speak === 'gemini' && geminiState.get().configured && !geminiState.get().limited) {
        // One clip per message, so the voice can carry its feeling across the whole message.
        const text = texts.join(' ')
        const clip = prepareGemini(speakable(text), styleFor(text), settings.geminiVoice, !!options.keep)
        const result = await playGemini(clip, () => run.current === token, begin, PREMIUM_WAIT_MS)
        if (result === 'stopped') return
        if (result === 'done') return finished()
        // 'failed' or 'slow': the browser voice says this message instead (below).
      }

      if (settings.speak === 'kokoro' && kokoroStatus.get().state === 'ready') {
        // Ask for every sentence at once (the worker makes them in order) and play each as soon as it's ready.
        const pending = sentences.map((s) => generate(s, settings.kokoroVoice))
        pending.forEach((p) => p.catch(() => {}))
        try {
          // Speed guard: a customer shouldn't wait in silence. If the first sentence isn't ready in
          // time, drop the natural voice for this message and let the browser voice say it.
          const first = await Promise.race([pending[0], new Promise<'slow'>((r) => window.setTimeout(() => r('slow'), SLOW_MS))])
          if (run.current !== token) return
          if (first === 'slow') {
            cancelAll()
            noteSlow()
            throw new Error('slow')
          }
          let last: Promise<void> = Promise.resolve()
          for (const p of pending) {
            const audio = await p
            if (run.current !== token) return
            begin()
            last = playChunk(audio.samples, audio.rate)
          }
          await last
          return finished()
        } catch {
          if (run.current !== token) return // stopped on purpose
          // The natural voice failed or was too slow: fall back to the browser's voice below.
        }
      }
      if (settings.speak === 'kokoro') loadKokoro()
      await speakWithBrowser(sentences, settings.browserVoice, begin)
      finished()
    },
    [hush],
  )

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
      cancelAll()
      stopBrowserSpeech()
      stopEars.current?.()
    },
    [],
  )

  /** Start preparing messages' audio before they are spoken (premium voice only), so they play sooner. */
  const prepare = useCallback((text: string, options: SpeakOptions = {}) => {
    const settings = getVoiceSettings()
    if (settings.speak !== 'gemini' || !geminiState.get().configured || geminiState.get().limited) return
    prepareGemini(speakable(text), styleFor(text), settings.geminiVoice, !!options.keep)
  }, [])

  return { listening, speaking, interim, error, listen, stop, speak, hush, prepare }
}

/** Start downloading the chosen on-device models in the background, so they're ready when needed. */
export function useVoicePreload() {
  const settings = useVoiceSettings()
  useEffect(() => {
    void probeGemini()
    void probeGpu()
    if (settings.speak === 'kokoro') loadKokoro()
    if (settings.listen === 'whisper') loadWhisper()
  }, [settings.speak, settings.listen])
}
