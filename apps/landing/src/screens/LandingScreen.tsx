import AccessibilitySection from '../components/organisms/AccessibilitySection'
import ContactSection from '../components/organisms/ContactSection'
import HeroSection from '../components/organisms/HeroSection'
import PilotTeaser from '../components/organisms/PilotTeaser'
import ProblemSection from '../components/organisms/ProblemSection'
import HowSummary from '../components/organisms/HowSummary'
import SectorsStrip from '../components/organisms/SectorsStrip'
import StatementBand from '../components/organisms/StatementBand'
import TrustSection from '../components/organisms/TrustSection'
import { usePageTitle } from '../router'
import { useToast } from '../toast'

export default function LandingScreen() {
  usePageTitle('Assista: Help without the form')
  const showToast = useToast()

  return (
    <>
      <HeroSection showToast={showToast} />
      <SectorsStrip />
      <ProblemSection />
      <HowSummary />
      <AccessibilitySection />
      <TrustSection />
      <StatementBand />
      <PilotTeaser />
      <ContactSection />
    </>
  )
}
