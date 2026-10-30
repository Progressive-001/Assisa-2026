import Shell from './components/Shell'
import DashboardScreen from './screens/DashboardScreen'
import LoginScreen from './screens/LoginScreen'
import RequestDetailScreen from './screens/RequestDetailScreen'
import RequestScreen from './screens/RequestScreen'
import RequestsScreen from './screens/RequestsScreen'
import { useStore } from './store'
import { StoreProvider } from './StoreProvider'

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
  return (
    <StoreProvider>
      <Screens />
    </StoreProvider>
  )
}
