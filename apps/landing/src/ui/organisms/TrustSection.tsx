import useInView from '../../lib/hooks/useInView'
import ArrowIcon from '../atoms/ArrowIcon'
import Link from '../atoms/Link'
import SectionHead from '../molecules/SectionHead'
import useSpotlight from '../../lib/hooks/useSpotlight'

export default function TrustSection() {
  // Play the status animation only while the strip is on screen.
  const [statusRef, playing] = useInView<HTMLDivElement>()
  const { ref: spotRef, cardProps } = useSpotlight(3)

  return (
    <section id="trust">
      <div className="wrap">
        <SectionHead
          title="Safe and in your control."
          lede="Assisa organises, people decide. It never asks for a PIN or OTP, and nothing shows as submitted until your system confirms it."
        />

        <div ref={spotRef} className="trust-grid spot" role="group" aria-label="Trust and safety principles">
          <article className="mode mode-dark trust-card" {...cardProps(0)}>
            <div className="trust-visual tv-chain" aria-hidden="true">
              <span>Assisa extracts</span>
              <i><ArrowIcon /></i>
              <span>Staff review</span>
              <i><ArrowIcon /></i>
              <span className="is-final">Customer confirms</span>
            </div>
            <div className="pc-label">Human-in-the-loop, always</div>
            <h3>Assisa organises. People decide.</h3>
            <p>Staff review and the <b>customer confirms</b>. Assisa never decides validity, refunds, or eligibility, and it cannot submit on its own.</p>
          </article>

          <article className="mode mode-dark trust-card" {...cardProps(1)}>
            <div className="trust-visual tv-warn" aria-hidden="true">
              <span className="tv-warn-icon">!</span>
              <div>
                <b>Please don’t share numbers like that with me.</b>
                <span>I’ve removed it to keep you safe.</span>
              </div>
            </div>
            <div className="pc-label">Secrets are never collected</div>
            <h3>No PIN, password, or OTP. Ever.</h3>
            <p>If a customer starts to share a PIN, OTP, BVN or NIN, Assisa removes it from the text before reading on and gently warns them. Identity checks stay in your own approved process. <span className="trust-note">Voice goes live only once you approve the speech provider.</span></p>
          </article>

          <article className="mode mode-dark trust-card" {...cardProps(2)}>
            <div ref={statusRef} className={`trust-visual tv-status${playing ? ' is-playing' : ''}`} aria-hidden="true">
              <span><i />Draft</span>
              <span><i />Awaiting system</span>
              <span><i />Submitted</span>
            </div>
            <div className="pc-label">Honest by design</div>
            <h3>“Submitted” only when the institution confirms it.</h3>
            <p>No reference number is ever invented. Every value keeps its source, and every change is written to the request’s audit trail, stored in your approved system for the pilot.</p>
          </article>
        </div>
        <Link className="more-link" to="/security">Read the full security &amp; privacy overview <ArrowIcon /></Link>
      </div>
    </section>
  )
}
