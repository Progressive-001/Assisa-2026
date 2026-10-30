import AccessibilitySection from '../organisms/AccessibilitySection'
import ContactSection from '../organisms/ContactSection'
import HeroSection from '../organisms/HeroSection'
import PilotTeaser from '../organisms/PilotTeaser'
import ProblemSection from '../organisms/ProblemSection'
import HowSummary from '../organisms/HowSummary'
import SectorsStrip from '../organisms/SectorsStrip'
import StatementBand from '../organisms/StatementBand'
import TrustSection from '../organisms/TrustSection'
import { usePageTitle } from '../../app/router'
import { useToast } from '../../app/toast'

export default function LandingScreen() {
  usePageTitle('Assisa: Help without the form')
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
