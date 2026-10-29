import { createContext, useContext } from 'react'

export const ToastContext = createContext<(message: string) => void>(() => {})

/** Shows a short confirmation message at the bottom of the screen. */
export function useToast() {
  return useContext(ToastContext)
}
