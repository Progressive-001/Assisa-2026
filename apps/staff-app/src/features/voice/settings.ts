import { useSyncExternalStore } from 'react'
import { canBrowserListen } from './stt/browserStt'
import { probeGemini } from './tts/geminiTts'
import type { VoiceSettings } from './types'

// Voice settings are a device preference (not request data), so they may be remembered in
// localStorage. Every read and write is guarded: storage can be blocked.

// v4: the premium voice (Gemini) is now the default wherever it is set up, so everyone gets it once.
const KEY = 'assisa.voice.v4'

const DEFAULTS: VoiceSettings = {
  sound: true,
  // Until the server confirms the premium voice is set up (below), the browser's own voice: instant,
  // no download, and natural in Microsoft Edge (Ezinne, Abeo). It is also the fallback.
  // The private on-device voice (Kokoro) is opt-in: it needs a strong graphics card.
  speak: 'browser',
  geminiVoice: 'Sulafat',
  kokoroVoice: 'af_heart',
  browserVoice: '',
  listen: canBrowserListen ? 'browser' : 'whisper',
}

function read(): { settings: VoiceSettings; saved: boolean } {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? { settings: { ...DEFAULTS, ...(JSON.parse(raw) as Partial<VoiceSettings>) }, saved: true } : { settings: DEFAULTS, saved: false }
  } catch {
    return { settings: DEFAULTS, saved: false }
  }
}

const initial = read()
let current = initial.settings
let touched = false
const listeners = new Set<() => void>()

export function getVoiceSettings() {
  return current
}

export function setVoiceSettings(change: Partial<VoiceSettings>) {
  touched = true
  current = { ...current, ...change }
  try {
    localStorage.setItem(KEY, JSON.stringify(current))
  } catch {
    // Storage blocked: the choice lasts for this visit only.
  }
  listeners.forEach((l) => l())
}

// First visit on this laptop: use the premium voice if the server has it set up. Not saved, so it is
// decided again each visit until staff choose something themselves.
if (!initial.saved && typeof window !== 'undefined') {
  void probeGemini().then((configured) => {
    if (!configured || touched || current.speak !== 'browser') return
    current = { ...current, speak: 'gemini' }
    listeners.forEach((l) => l())
  })
}

export function useVoiceSettings(): VoiceSettings {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    getVoiceSettings,
  )
}
