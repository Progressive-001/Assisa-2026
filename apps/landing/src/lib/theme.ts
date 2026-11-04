import { useSyncExternalStore } from 'react'

// Light or dark. The device's own setting decides until the visitor picks one; their pick is
// remembered on this device (key shared with the staff app). index.html applies it before the
// page draws, so there is no flash of the wrong theme.

export type Theme = 'light' | 'dark'
const KEY = 'assisa.theme'
const media = typeof window !== 'undefined' ? window.matchMedia('(prefers-color-scheme: light)') : null
const listeners = new Set<() => void>()

function stored(): Theme | null {
  try {
    const v = localStorage.getItem(KEY)
    return v === 'light' || v === 'dark' ? v : null
  } catch {
    return null
  }
}

const device = (): Theme => (media?.matches ? 'light' : 'dark')
export const currentTheme = (): Theme => stored() ?? device()

function apply(theme: Theme) {
  document.documentElement.dataset.theme = theme
  document.documentElement.style.colorScheme = theme
  listeners.forEach((l) => l())
}

export function setTheme(theme: Theme) {
  try {
    localStorage.setItem(KEY, theme)
  } catch {
    // Storage blocked: the choice lasts for this visit only.
  }
  apply(theme)
}

// Follow the device while the visitor hasn't chosen.
media?.addEventListener('change', () => {
  if (!stored()) apply(device())
})

export function useTheme(): Theme {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => (document.documentElement.dataset.theme === 'light' ? 'light' : 'dark'),
    () => 'dark',
  )
}
