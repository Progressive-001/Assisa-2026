import HeroDemo from './HeroDemo'
import SectionHead from '../molecules/SectionHead'

type DemoSectionProps = { showToast: (message: string) => void }

/** The live preview: watch Assisa listen, fill the bank's form and read it back. Synthetic data. */
export default function DemoSection({ showToast }: DemoSectionProps) {
  return (
    <section id="demo" className="demo-section">
      <div className="wrap">
        <SectionHead
          title="Watch it fill the form."
          lede="Pick a request and watch. Switch between voice, text and staff help."
        />
        <div className="demo-stage">
          <HeroDemo showToast={showToast} />
          <p className="mock-cap">Illustrative prototype screens · synthetic data only</p>
        </div>
      </div>
    </section>
  )
}
