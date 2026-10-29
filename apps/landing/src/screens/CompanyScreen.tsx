import ArrowIcon from '../components/atoms/ArrowIcon'
import Link from '../components/atoms/Link'
import CtaBand from '../components/molecules/CtaBand'
import PageHero from '../components/molecules/PageHero'
import useSpotlight from '../hooks/useSpotlight'
import { usePageTitle } from '../router'

// Vision, principles and roadmap from PRD v1.2 §1, §6, §30, §31 and §33.

const PRINCIPLES = [
  { title: 'Accessibility is the core', body: 'Built first for the people forms leave behind: elderly customers, low literacy, disabilities, unfamiliar language.' },
  { title: 'AI assists, people decide', body: 'AI organises information. Staff review it, the customer confirms it, and the institution decides.' },
  { title: 'Honest by design', body: 'Never “Submitted” without acknowledgement, never an invented reference, never a guess shown as fact.' },
  { title: 'Prove it, then grow', body: 'One workflow at a time, measured against today’s process, before anything expands.' },
]

const ROADMAP = [
  { phase: 'Phase 1', status: 'Now', title: 'Bank complaint intake', body: 'One complaint workflow in 2–3 bank branches, measured against the current manual process.' },
  { phase: 'Phase 2', status: 'Next', title: 'More bank services', body: 'Card replacement, account updates, transaction disputes, statement requests, and approved identity handoff.' },
  { phase: 'Phase 3', status: 'Later', title: 'Other institutions', body: 'Insurance, healthcare, telecom, government, utilities and education.' },
  { phase: 'Phase 4', status: 'Vision', title: 'Universal assisted service', body: 'An accessibility layer between people and every institution they depend on.' },
]

export default function CompanyScreen() {
  usePageTitle('Company · Assista')
  const { ref: spotRef, cardProps } = useSpotlight(ROADMAP.length)

  return (
    <>
      <PageHero
        kicker="Company"
        title={<>People shouldn’t have to understand how an institution works <em>to get help from it.</em></>}
        lede="Assista is building an accessibility layer between people and institutions. The institution defines the information it needs. The customer explains what they need. Assista translates between the two."
      />

      <section className="tight-top">
        <div className="wrap">
          <h2>What we believe.</h2>
          <div className="grid-4">
            {PRINCIPLES.map((item) => (
              <article className="mode mode-dark tl-card" key={item.title}>
                <h3>{item.title}</h3>
                <p>{item.body}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section id="roadmap">
        <div className="wrap">
          <h2>Where we are going.</h2>
          <p className="lede" style={{ maxWidth: 760 }}>We start with one bank workflow and earn the right to grow, sector by sector.</p>
          <div ref={spotRef} className="roadmap spot">
            {ROADMAP.map((item, index) => (
              <article key={item.phase} className={index === 0 ? 'is-now' : ''} {...cardProps(index)}>
                <div className="roadmap-top"><span>{item.phase}</span><em>{item.status}</em></div>
                <h3>{item.title}</h3>
                <p>{item.body}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section>
        <div className="wrap">
          <div className="about-note">
            <div>
              <h2>Who we are.</h2>
              <p className="lede">Assista is a working name; the final brand will be decided later. The product is led by Emmanuel, Product Owner, and is preparing its first bank pilot.</p>
            </div>
            <Link className="btn btn-ghost" to="/contact">Contact us <ArrowIcon /></Link>
          </div>
        </div>
      </section>

      <CtaBand title="Why should the customer have to fill this form at all?" desc="Help us prove there is a better way, starting with one workflow." />
    </>
  )
}
