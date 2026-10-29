import AccessibilitySection from '../components/organisms/AccessibilitySection'
import ContactSection from '../components/organisms/ContactSection'
import FaqSection from '../components/organisms/FaqSection'
import HeroSection from '../components/organisms/HeroSection'
import ModesSection from '../components/organisms/ModesSection'
import PilotSection from '../components/organisms/PilotSection'
import ProblemSection from '../components/organisms/ProblemSection'
import ProcessSection from '../components/organisms/ProcessSection'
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
      <ProcessSection />
      <AccessibilitySection />
      <ModesSection />
      <TrustSection />
      <StatementBand />
      <PilotSection />
      <FaqSection />
      <ContactSection showToast={showToast} />
    </>
  )
}
