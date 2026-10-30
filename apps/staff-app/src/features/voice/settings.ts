import { useSyncExternalStore } from 'react'
import { canBrowserListen } from './stt/browserStt'
import type { VoiceSettings } from './types'

// Voice settings are a device preference (not request data), so they may be remembered in
// localStorage. Every read and write is guarded: storage can be blocked.

// v5: Gemini is now the only speaking voice.
const KEY = 'assisa.voice.v5'

const DEFAULTS: VoiceSettings = {
  sound: true,
  geminiVoice: 'Sulafat',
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
