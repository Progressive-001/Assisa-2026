import AccessibilitySection from '../organisms/AccessibilitySection'
import FaqSection from '../organisms/FaqSection'
import { FAQS } from '../../data/landingContent'
import HeroSection from '../organisms/HeroSection'
import PilotTeaser from '../organisms/PilotTeaser'
import ProblemSection from '../organisms/ProblemSection'
import HowSummary from '../organisms/HowSummary'
import DemoSection from '../organisms/DemoSection'
import SectorsStrip from '../organisms/SectorsStrip'
import StatementBand from '../organisms/StatementBand'
import TrustSection from '../organisms/TrustSection'
import { usePageTitle } from '../../app/router'
import { useToast } from '../../app/toast'

// The questions people ask before they click: trying first, data, systems, time, hardware.
const HOME_FAQS = [
  'Can we try Assisa before we commit?',
  'What about national ID numbers, PINs and passwords?',
  'Does Assisa replace our core or case-management system?',
  'What if we have no API ready?',
  'What does the pilot cost us in staff time?',
  'Do we need new hardware?',
]

export default function LandingScreen() {
  usePageTitle('Assisa: Help without the form')
  const showToast = useToast()

  return (
    <>
      <HeroSection />
      <SectorsStrip />
      <ProblemSection />
      <HowSummary />
      <DemoSection showToast={showToast} />
      <AccessibilitySection />
      <TrustSection />
      <StatementBand />
      <PilotTeaser />
      <FaqSection
        items={HOME_FAQS.map((q) => FAQS.find((f) => f.q === q)!)}
        title="Questions before you try."
        lede="Straight answers on trying Assisa, your data, your systems and your team’s time."
        more
      />
    </>
  )
}
