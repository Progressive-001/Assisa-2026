import AccessibilitySection from '../organisms/AccessibilitySection'
import FaqSection from '../organisms/FaqSection'
import { FAQS } from '../../data/landingContent'
import HeroSection from '../organisms/HeroSection'
import PageEnd from '../molecules/PageEnd'
import PilotTeaser from '../organisms/PilotTeaser'
import ProblemSection from '../organisms/ProblemSection'
import HowSummary from '../organisms/HowSummary'
import DemoSection from '../organisms/DemoSection'
import SectorsStrip from '../organisms/SectorsStrip'
import StatementBand from '../organisms/StatementBand'
import TrustSection from '../organisms/TrustSection'

// The two questions people ask before they click: can we try it, and does it replace our system.
// The rest are on /faq.
const HOME_FAQS = [
  'Can we try Assisa Agent before we commit?',
  'Does Assisa Agent replace our core or case-management system?',
  'What about national ID numbers, PINs and passwords?',
  'Is the customer’s voice recorded?',
  'Which languages does Assisa Agent support?',
  'Do we need new hardware?',
]

export default function LandingScreen() {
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
        lede="Straight answers. The rest are on the FAQ page."
        more
      />
      <PageEnd title="Try it on one of your forms." desc="Bring one intake form, and we will show how Assisa Agent would fill it." />
    </>
  )
}
