import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { ToastContext } from '../../app/toast'
import DemoToast from '../atoms/DemoToast'
import SiteFooter from './SiteFooter'
import SiteHeader from './SiteHeader'

/** Header, page content, footer and the shared demo toast, for every page. */
export default function SiteLayout({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState('')
  const [toastKey, setToastKey] = useState(0)
  const toastTimer = useRef<number | undefined>(undefined)

  useEffect(() => () => window.clearTimeout(toastTimer.current), [])

  const showToast = useCallback((message: string) => {
    window.clearTimeout(toastTimer.current)
    setToast(message)
    setToastKey((key) => key + 1)
    toastTimer.current = window.setTimeout(() => setToast(''), 3400)
  }, [])

  return (
    <ToastContext.Provider value={showToast}>
      <SiteHeader />
      <main id="main" tabIndex={-1}>{children}</main>
      <SiteFooter />
      <DemoToast message={toast} id={toastKey} />
    </ToastContext.Provider>
  )
}
