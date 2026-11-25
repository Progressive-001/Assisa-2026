import { useEffect } from 'react'
import SiteLayout from '../ui/organisms/SiteLayout'
import { ASSISA_AGENT } from '../data/products'
import { findSolution } from '../data/solutions'
import { correctAddress, openAtAddressPart, usePathname } from './router'
import useReveal from '../lib/hooks/useReveal'
import AssisaAgentScreen from '../ui/screens/AssisaAgentScreen'
import CompanyScreen from '../ui/screens/CompanyScreen'
import LandingScreen from '../ui/screens/LandingScreen'
import PilotScreen from '../ui/screens/PilotScreen'
import PrivacyScreen from '../ui/screens/PrivacyScreen'
import SecurityScreen from '../ui/screens/SecurityScreen'
import { ContactScreen, FaqScreen, NotFoundScreen } from '../ui/screens/SimpleScreens'
import { SolutionScreen, SolutionsIndexScreen } from '../ui/screens/SolutionScreen'

// Addresses that have moved. A link someone shared keeps working: the page opens straight away and the
// address bar is corrected, keeping the part after "#" (so /product#staff still lands on the staff console).
const MOVED: Record<string, string> = {
  '/product': ASSISA_AGENT.to,
  // Until there is a second product, "Products" is the one product's page.
  '/products': ASSISA_AGENT.to,
}

function Page({ path }: { path: string }) {
  switch (path) {
    case '/':
      return <LandingScreen />
    case ASSISA_AGENT.to:
      return <AssisaAgentScreen />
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
  // Treat "/company/" like "/company".
  const asked = usePathname().replace(/\/+$/, '') || '/'
  const path = MOVED[asked] ?? asked
  useEffect(() => {
    if (path !== asked) correctAddress(path)
  }, [path, asked])
  useEffect(openAtAddressPart, [])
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
