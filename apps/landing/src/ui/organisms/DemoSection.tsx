import HeroScene from './HeroScene'
import SectionHead from '../molecules/SectionHead'

/** The staged preview follows the customer conversation through the bank-side review. */
export default function DemoSection() {
  return (
    <section id="demo" className="demo-section">
      <div className="wrap">
        <SectionHead
          title="Watch it fill the form."
          lede="A made-up Pidgin complaint becomes a customer-checked bank form."
        />
        <div className="demo-stage">
          <HeroScene />
          <p className="mock-cap">Stageshow walkthrough · made-up details · no real transaction is submitted</p>
        </div>
      </div>
    </section>
  )
}
