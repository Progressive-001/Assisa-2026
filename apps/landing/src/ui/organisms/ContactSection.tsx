import ArrowIcon from '../atoms/ArrowIcon'
import Link from '../atoms/Link'
import ContactForm from '../molecules/ContactForm'

/** The closing card on the home page. */
export default function ContactSection() {
  return (
    <div className="wrap">
      <div className="final" id="pilot-contact">
        <h2>Book a pilot session.</h2>
        <p>Book a 45-minute working session with your sponsor, compliance and operations leads. We will map one intake workflow, agree the pilot locations, and name what success must prove, before any code touches a real customer.</p>
        <ContactForm />
        <Link className="more-link" to="/faq">Questions first? Read the FAQ <ArrowIcon /></Link>
      </div>
    </div>
  )
}
