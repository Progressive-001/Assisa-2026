import { useEffect, useState } from 'react'

// The browser's own voices. In Microsoft Edge these include free natural (neural) voices, among them
// two in Nigerian English, Ezinne and Abeo: fast, no download, and the best choice on most laptops.
// Edge's natural voices are spoken by Microsoft's online service (the text is sent there), so the
// prototype uses made-up details only.

export const canBrowserSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window

const NATURAL = /natural|online|neural/i

/** How natural a voice sounds, best first. Neural "Natural"/"Online" voices (free in Edge) beat the old robotic ones;
 *  among them Nigerian English comes first, and a warm female voice (Ezinne) before the male one (Abeo). */
function score(v: SpeechSynthesisVoice) {
  const natural = NATURAL.test(v.name) ? 100 : /google/i.test(v.name) ? 40 : 0
  const accent = v.lang === 'en-NG' ? 50 : v.lang === 'en-GB' ? 20 : v.lang === 'en-ZA' || v.lang === 'en-KE' ? 15 : v.lang === 'en-US' ? 10 : 0
  const preferred = /ezinne/i.test(v.name) ? 2 : /abeo/i.test(v.name) ? 1 : 0
  return natural + accent + preferred
}

export const isNaturalVoice = (v: SpeechSynthesisVoice) => NATURAL.test(v.name)

/** The voice the browser engine will use for this setting: the chosen one, or else the best. */
export function resolveBrowserVoice(name: string): SpeechSynthesisVoice | undefined {
  const voices = browserVoices()
  return voices.find((v) => v.name === name) ?? voices[0]
}

/** English voices this browser offers, most natural first. Incomplete entries (a known Edge glitch) are skipped. */
export function browserVoices(): SpeechSynthesisVoice[] {
  if (!canBrowserSpeak) return []
  return window.speechSynthesis
    .getVoices()
    .filter((v) => v && typeof v.name === 'string' && typeof v.lang === 'string' && v.lang.toLowerCase().startsWith('en'))
    .sort((a, b) => score(b) - score(a))
}

/** The browser loads its voice list a moment after the page opens. */
export function useBrowserVoices() {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>(() => browserVoices())
  useEffect(() => {
    if (!canBrowserSpeak) return
    const update = () => setVoices(browserVoices())
    window.speechSynthesis.addEventListener('voiceschanged', update)
    update()
    return () => window.speechSynthesis.removeEventListener('voiceschanged', update)
  }, [])
  return voices
}

/** "Microsoft Ezinne Online (Natural) - English (Nigeria)" → "Ezinne (natural) · Nigeria". */
export function browserVoiceLabel(v: SpeechSynthesisVoice) {
  const name = v.name.replace(/^(Microsoft|Google)\s+/i, '').replace(/\s*(Online)?\s*\(Natural\)/i, '').replace(/\s*-\s*.*$/, '').trim()
  const region = new Intl.DisplayNames(['en'], { type: 'region' }).of(v.lang.split('-')[1] ?? '') ?? v.lang
  return `${name}${NATURAL.test(v.name) ? ' (natural)' : ''} · ${region}`
}

/** Wait (briefly) for the voice list, so the very first message isn't lost. */
export function voicesReady(): Promise<void> {
  if (!canBrowserSpeak || window.speechSynthesis.getVoices().length) return Promise.resolve()
  return new Promise((resolve) => {
    const done = () => {
      window.speechSynthesis.removeEventListener('voiceschanged', done)
      resolve()
    }
    window.speechSynthesis.addEventListener('voiceschanged', done)
    window.setTimeout(done, 1500)
  })
}

/** Speak sentences one after another. Resolves when finished (or stopped). */
export async function speakWithBrowser(sentences: string[], voiceName: string, onStart: () => void): Promise<void> {
  if (!canBrowserSpeak || !sentences.length) return
  const synth = window.speechSynthesis
  synth.cancel()
  await voicesReady()
  const voice = resolveBrowserVoice(voiceName)
  // Speaking straight after cancel() is sometimes dropped by Chrome; a short pause avoids it.
  await new Promise((r) => window.setTimeout(r, 60))
  await new Promise<void>((resolve) => {
    sentences.forEach((sentence, i) => {
      const u = new SpeechSynthesisUtterance(sentence)
      if (voice) u.voice = voice
      u.lang = voice?.lang ?? 'en-GB'
      u.rate = voice && NATURAL.test(voice.name) ? 1 : 0.95
      if (i === 0) u.onstart = onStart
      if (i === sentences.length - 1) {
        u.onend = () => resolve()
        u.onerror = () => resolve()
      }
      synth.speak(u)
    })
  })
}

export function stopBrowserSpeech() {
  if (canBrowserSpeak) window.speechSynthesis.cancel()
}
