import HeroScene from './HeroScene'
import SectionHead from '../molecules/SectionHead'

/** The demo, played by the product itself: the customer's conversation, then the bank's side. */
export default function DemoSection() {
  return (
    <section id="demo" className="demo-section">
      <div className="wrap">
        <SectionHead
          title="Watch it fill the form."
          lede="The real demo, playing itself: a made-up Pidgin complaint becomes a customer-checked bank form, and you step behind the counter to approve it."
        />
        <div className="demo-stage">
          <HeroScene />
        </div>
      </div>
    </section>
  )
}
