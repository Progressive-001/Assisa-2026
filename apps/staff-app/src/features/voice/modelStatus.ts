import { useSyncExternalStore } from 'react'
import type { ModelStatus } from './types'

/** A tiny observable value, shared by every screen (model download state, speed, …). */
export function createStore<T>(initial: T) {
  let value = initial
  const listeners = new Set<() => void>()
  return {
    get: () => value,
    set(next: T) {
      value = next
      listeners.forEach((l) => l())
    },
    subscribe(l: () => void) {
      listeners.add(l)
      return () => {
        listeners.delete(l)
      }
    },
  }
}

export type Store<T> = ReturnType<typeof createStore<T>>

export function useStoreValue<T>(store: Store<T>): T {
  return useSyncExternalStore(store.subscribe, store.get)
}

/** "Downloading 42%", "Ready", … for the settings panel. */
export function describeStatus(s: ModelStatus, readyText = 'Ready') {
  if (s.state === 'loading') return `Downloading… ${Math.round(s.progress * 100)}%`
  if (s.state === 'ready') return readyText
  if (s.state === 'error') return `Couldn’t load (${s.message}).`
  return 'Not downloaded yet'
}
