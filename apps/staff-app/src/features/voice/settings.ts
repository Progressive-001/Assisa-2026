import { useSyncExternalStore } from 'react'
import { probeGpu } from './gpu'
import { canBrowserListen } from './stt/browserStt'
import type { VoiceSettings } from './types'

// Voice settings are a device preference (not request data), so they may be remembered in
// localStorage. Every read and write is guarded: storage can be blocked.

const KEY = 'assisa.voice.v2'

const DEFAULTS: VoiceSettings = {
  sound: true,
  // The natural voice needs a usable graphics card to keep up with a conversation. Until that is
  // confirmed (below), start with the browser voice.
  speak: 'browser',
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

// First visit on this laptop: prefer the natural voice if the graphics card really works.
if (!initial.saved && typeof window !== 'undefined') {
  void probeGpu().then((ok) => {
    if (ok && current.speak === 'browser') setVoiceSettings({ speak: 'kokoro' })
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
