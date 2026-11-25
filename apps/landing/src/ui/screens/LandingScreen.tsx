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

// The questions people ask before they click: trying first, data, systems, hardware. The rest are on /faq.
const HOME_FAQS = [
  'Can we try Assisa Agent before we commit?',
  'What about national ID numbers, PINs and passwords?',
  'Does Assisa Agent replace our core or case-management system?',
  'Do we need new hardware?',
]

export default function LandingScreen() {
  usePageTitle('Assisa: Assisa Agent fills bank forms by voice or text')

  return (
    <>
      <HeroSection />
      <SectorsStrip />
      <ProblemSection />
      <HowSummary />
      <DemoSection />
      <AccessibilitySection />
      <TrustSection />
      <StatementBand />
      <PilotTeaser />
      <FaqSection
        items={HOME_FAQS.map((q) => FAQS.find((f) => f.q === q)!)}
        title="Questions before you try."
        lede="Straight answers. More on the FAQ page."
        more
      />
    </>
  )
}
