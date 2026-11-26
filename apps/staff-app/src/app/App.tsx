import Shell from '../ui/organisms/Shell'
import DashboardScreen from '../ui/screens/DashboardScreen'
import LoginScreen from '../ui/screens/LoginScreen'
import RequestDetailScreen from '../ui/screens/RequestDetailScreen'
import RequestScreen from '../ui/screens/RequestScreen'
import RequestsScreen from '../ui/screens/RequestsScreen'
import FormsScreen from '../ui/screens/FormsScreen'
import FormScreen from '../ui/screens/FormScreen'
import { useStore } from './store'
import { StoreProvider } from './store/StoreProvider'
import KioskDemo from '../ui/screens/KioskDemo'
import { isGuestPath } from '../features/guest/guest'
import { isKioskPath } from '../features/kiosk/kiosk'
import KioskScreen from '../ui/screens/KioskScreen'
import ApprovePage from '../ui/screens/ApprovePage'
import { isApprovePath } from '../features/case/approvePath'
import { isConsoleAddress, titleOf } from './address'
import { useEffect } from 'react'
import { probeVoice } from '../features/voice/tts/cloudTts'
import { guestDemoOpen } from '../features/privacy/bankMode'

function Screens() {
  const { session, view } = useStore()
  // The tab (and the browser's history) names the page's kind, never who it is about.
  const title = session ? titleOf(view) : undefined
  useEffect(() => {
    if (!title) return
    const usual = document.title
    document.title = title
    return () => {
      document.title = usual
    }
  }, [title])
  if (!session) return <LoginScreen />
  return (
    <Shell>
      {view.name === 'dashboard' && <DashboardScreen />}
      {view.name === 'requests' && <RequestsScreen />}
      {view.name === 'new' && <RequestScreen key={view.id} id={view.id} />}
      {view.name === 'request' && <RequestDetailScreen key={view.id} id={view.id} />}
      {view.name === 'forms' && <FormsScreen />}
      {view.name === 'form' && <FormScreen key={view.id} id={view.id} />}
    </Shell>
  )
}

/** "Try the demo". On a deployment where it is switched off (a bank's own, in Bank Privacy Mode:
 *  server/bankPrivacy.ts) the address opens the sign-in instead: the server refuses a guest there,
 *  so the demo could only fail. Everywhere else it opens at once, as before. */
function DemoDoor() {
  useEffect(() => {
    void probeVoice().then(() => {
      if (!guestDemoOpen()) window.location.replace(window.location.pathname.replace(/\/try\/?$/, '/') || '/')
    })
  }, [])
  return (
    <StoreProvider guest kiosk>
      <KioskDemo />
    </StoreProvider>
  )
}

export default function App() {
  // A page of the staff console (/requests/…, /forms/…) is never one of the other doors, whatever its ID ends in.
  const consolePage = typeof window !== 'undefined' && isConsoleAddress(window.location.pathname)
  // The branch kiosk: a tablet on the wall; a staff member signs in once and starts it.
  if (!consolePage && isKioskPath()) {
    return (
      <StoreProvider kiosk>
        <KioskScreen />
      </StoreProvider>
    )
  }
  // A one-tap approval link, on a supervisor's phone: sign in, then just that one decision.
  if (!consolePage && isApprovePath()) {
    return (
      <StoreProvider>
        <ApprovePage />
      </StoreProvider>
    )
  }
  // "Try the demo" on the public site: the branch kiosk in demo mode. No sign-in, nothing saved.
  if (!consolePage && isGuestPath()) {
    return <DemoDoor />
  }
  return (
    <StoreProvider addressed>
      <Screens />
    </StoreProvider>
  )
}
