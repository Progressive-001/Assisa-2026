import { useSyncExternalStore } from 'react'
import { canBrowserListen } from './stt/browserStt'
import type { VoiceSettings } from './types'

// Voice settings are a device preference (not request data), so they may be remembered in
// localStorage. Every read and write is guarded: storage can be blocked.

// v3: the default is now the browser's own voice (in Edge: natural Nigerian English voices), so
// everyone gets it once. Earlier saved choices were made before that was the default.
const KEY = 'assisa.voice.v3'

const DEFAULTS: VoiceSettings = {
  sound: true,
  // The browser's voice: instant, no download, and natural in Microsoft Edge (Ezinne, Abeo).
  // The private on-device voice (Kokoro) is opt-in: it needs a strong graphics card, and on a
  // typical office laptop it is either too slow or fails to load.
  speak: 'browser',
  kokoroVoice: 'af_heart',
  browserVoice: '',
  listen: canBrowserListen ? 'browser' : 'whisper',
}

function read(): VoiceSettings {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? { ...DEFAULTS, ...(JSON.parse(raw) as Partial<VoiceSettings>) } : DEFAULTS
  } catch {
    return DEFAULTS
  }
}

let current = read()
const listeners = new Set<() => void>()

export function getVoiceSettings() {
  return current
}

export function setVoiceSettings(change: Partial<VoiceSettings>) {
  current = { ...current, ...change }
  try {
    localStorage.setItem(KEY, JSON.stringify(current))
  } catch {
    // Storage blocked: the choice lasts for this visit only.
  }
  listeners.forEach((l) => l())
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
