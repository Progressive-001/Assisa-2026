// Light or dark. The same rules as the public site: <html data-theme="light|dark">; by default
// the theme follows the device; a visitor's own choice is kept in localStorage under
// "assisa.theme" ("light" or "dark"; absent = follow the device). index.html sets the theme
// before the app loads, so the page never flashes the wrong one.

export type Theme = 'light' | 'dark'

export const THEME_KEY = 'assisa.theme'

const isTheme = (v: unknown): v is Theme => v === 'light' || v === 'dark'

const deviceQuery = () =>
  typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-color-scheme: light)') : null

/** The visitor's own choice, or null when the theme follows the device. */
export function storedTheme(): Theme | null {
  try {
    const v = localStorage.getItem(THEME_KEY)
    return isTheme(v) ? v : null
  } catch {
    return null
  }
}

/** The device's setting (dark when the device says nothing). */
export function deviceTheme(): Theme {
  return deviceQuery()?.matches ? 'light' : 'dark'
}

/** The theme in use now. */
export function getTheme(): Theme {
  if (typeof document !== 'undefined') {
    const shown = document.documentElement.dataset.theme
    if (isTheme(shown)) return shown
  }
  return storedTheme() ?? deviceTheme()
}

const listeners = new Set<(theme: Theme) => void>()

function apply(theme: Theme) {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  if (root.dataset.theme !== theme) root.dataset.theme = theme
  root.style.colorScheme = theme
  listeners.forEach((fn) => fn(theme))
}

/** Use this theme from now on (null: follow the device again). */
export function setTheme(theme: Theme | null) {
  try {
    if (theme) localStorage.setItem(THEME_KEY, theme)
    else localStorage.removeItem(THEME_KEY)
  } catch {
    // Storage blocked (private mode, policy): the choice still applies to this page.
  }
  apply(theme ?? deviceTheme())
}

let watching = false

function watch() {
  if (watching || typeof window === 'undefined') return
  watching = true
  // The device switches between light and dark: follow it, unless the visitor chose a theme.
  deviceQuery()?.addEventListener('change', () => {
    if (!storedTheme()) apply(deviceTheme())
  })
  // A choice made in another tab of the same site.
  window.addEventListener('storage', (e) => {
    if (e.key === THEME_KEY || e.key === null) apply(storedTheme() ?? deviceTheme())
  })
}

/** Called with the new theme whenever it changes. Returns the unsubscribe function. */
export function subscribe(fn: (theme: Theme) => void): () => void {
  watch()
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}
