import Shell from '../ui/organisms/Shell'
import DashboardScreen from '../ui/screens/DashboardScreen'
import LoginScreen from '../ui/screens/LoginScreen'
import RequestDetailScreen from '../ui/screens/RequestDetailScreen'
import RequestScreen from '../ui/screens/RequestScreen'
import RequestsScreen from '../ui/screens/RequestsScreen'
import { useStore } from './store'
import { StoreProvider } from './store/StoreProvider'
import GuestScreen from '../ui/screens/GuestScreen'
import { isGuestPath } from '../features/guest/guest'

function Screens() {
  const { session, view } = useStore()
  if (!session) return <LoginScreen />
  return (
    <Shell>
      {view.name === 'dashboard' && <DashboardScreen />}
      {view.name === 'requests' && <RequestsScreen />}
      {view.name === 'new' && <RequestScreen key={view.id} id={view.id} />}
      {view.name === 'request' && <RequestDetailScreen key={view.id} id={view.id} />}
    </Shell>
  )
}

export default function App() {
  // "Try the demo" on the public site: a guest space, no sign-in.
  if (isGuestPath()) {
    return (
      <StoreProvider guest>
        <GuestScreen />
      </StoreProvider>
    )
  }
  return (
    <StoreProvider>
      <Screens />
    </StoreProvider>
  )
}
