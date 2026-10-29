import { useEffect, useRef, useState } from 'react'
import AccessibilitySection from '../components/organisms/AccessibilitySection'
import ContactSection from '../components/organisms/ContactSection'
import FaqSection from '../components/organisms/FaqSection'
import HeroSection from '../components/organisms/HeroSection'
import ModesSection from '../components/organisms/ModesSection'
import PilotSection from '../components/organisms/PilotSection'
import ProblemSection from '../components/organisms/ProblemSection'
import ProcessSection from '../components/organisms/ProcessSection'
import SectorsStrip from '../components/organisms/SectorsStrip'
import SiteFooter from '../components/organisms/SiteFooter'
import SiteHeader from '../components/organisms/SiteHeader'
import StatementBand from '../components/organisms/StatementBand'
import TrustSection from '../components/organisms/TrustSection'
import DemoToast from '../components/atoms/DemoToast'

export default function LandingScreen() {
  const [toast, setToast] = useState('')
  const [toastKey, setToastKey] = useState(0)
  const toastTimer = useRef<number | undefined>(undefined)

  useEffect(() => () => window.clearTimeout(toastTimer.current), [])

  function showToast(message: string) {
    window.clearTimeout(toastTimer.current)
    setToast(message)
    setToastKey((key) => key + 1)
    toastTimer.current = window.setTimeout(() => setToast(''), 3400)
  }

  return (
    <>
      <SiteHeader />
      <main id="main">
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
      </main>
      <SiteFooter />
      <DemoToast message={toast} id={toastKey} />
    </>
  )
}
