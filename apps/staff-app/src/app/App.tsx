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

function Screens() {
  const { session, view } = useStore()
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

export default function App() {
  // The branch kiosk: a tablet on the wall; a staff member signs in once and starts it.
  if (isKioskPath()) {
    return (
      <StoreProvider kiosk>
        <KioskScreen />
      </StoreProvider>
    )
  }
  // A one-tap approval link, on a supervisor's phone: sign in, then just that one decision.
  if (isApprovePath()) {
    return (
      <StoreProvider>
        <ApprovePage />
      </StoreProvider>
    )
  }
  // "Try the demo" on the public site: the branch kiosk in demo mode. No sign-in, nothing saved.
  if (isGuestPath()) {
    return (
      <StoreProvider guest kiosk>
        <KioskDemo />
      </StoreProvider>
    )
  }
  return (
    <StoreProvider>
      <Screens />
    </StoreProvider>
  )
}
