import SiteLayout from '../ui/organisms/SiteLayout'
import { findSolution } from '../data/solutions'
import { usePathname } from './router'
import useReveal from '../lib/hooks/useReveal'
import CompanyScreen from '../ui/screens/CompanyScreen'
import ConversationScreen from '../ui/screens/ConversationScreen'
import FilingScreen from '../ui/screens/FilingScreen'
import LandingScreen from '../ui/screens/LandingScreen'
import PilotScreen from '../ui/screens/PilotScreen'
import PrivacyScreen from '../ui/screens/PrivacyScreen'
import ProductScreen from '../ui/screens/ProductScreen'
import SecurityScreen from '../ui/screens/SecurityScreen'
import { ContactScreen, FaqScreen, NotFoundScreen } from '../ui/screens/SimpleScreens'
import { SolutionScreen, SolutionsIndexScreen } from '../ui/screens/SolutionScreen'

function Page({ path }: { path: string }) {
  switch (path) {
    case '/':
      return <LandingScreen />
    case '/product':
      return <ProductScreen />
    case '/product/conversation':
      return <ConversationScreen />
    case '/product/filing':
      return <FilingScreen />
    case '/solutions':
      return <SolutionsIndexScreen />
    case '/security':
      return <SecurityScreen />
    case '/pilot':
      return <PilotScreen />
    case '/company':
      return <CompanyScreen />
    case '/faq':
      return <FaqScreen />
    case '/contact':
      return <ContactScreen />
    case '/privacy':
      return <PrivacyScreen />
  }
  const solution = path.startsWith('/solutions/') ? findSolution(path.slice('/solutions/'.length)) : undefined
  return solution ? <SolutionScreen key={solution.slug} solution={solution} /> : <NotFoundScreen />
}

export default function App() {
  // Treat "/product/" like "/product".
  const path = usePathname().replace(/\/+$/, '') || '/'
  useReveal(path)
  return (
    <SiteLayout>
      {/* Keyed by path so each page fades in when you arrive on it. */}
      <div className="page-anim" key={path}>
        <Page path={path} />
      </div>
    </SiteLayout>
  )
}
