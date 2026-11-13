import { useSyncExternalStore } from 'react'
import type { VoiceSettings } from './types'

// Voice settings are a device preference (not request data), so they may be remembered in
// localStorage. Every read and write is guarded: storage can be blocked.

// v6: OpenAI is now the default voice and listening (Gemini stays as a second voice).
const KEY = 'assisa.voice.v6'

/** The voice a device starts with: Assisa's usual voice (the shipped recordings are in it). */
export const DEFAULT_VOICE_SETTINGS: VoiceSettings = {
  sound: true,
  provider: 'openai',
  openaiVoice: 'marin',
  geminiVoice: 'Sulafat',
  // OpenAI listening when it is set up (checked when listening starts); otherwise the browser's.
  listen: 'openai',
  // The AI reads each message when OpenAI is set up; her own rules otherwise, or if it fails.
  understand: 'ai',
}

function read(): VoiceSettings {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? { ...DEFAULT_VOICE_SETTINGS, ...(JSON.parse(raw) as Partial<VoiceSettings>) } : DEFAULT_VOICE_SETTINGS
  } catch {
    return DEFAULT_VOICE_SETTINGS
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
    getVoiceSettings,
  )
}
