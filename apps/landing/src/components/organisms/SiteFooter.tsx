import BrandLogo from '../molecules/BrandLogo'

const COLUMNS = [
  {
    title: 'Product',
    links: [
      { label: 'The problem', href: '#problem' },
      { label: 'How it works', href: '#how' },
      { label: 'Accessibility & language', href: '#access' },
      { label: 'Staff & customer screens', href: '#modes' },
      { label: 'Trust & safety', href: '#trust' },
    ],
  },
  {
    title: 'Pilot',
    links: [
      { label: 'The first pilot', href: '#pilot' },
      { label: 'How a pilot runs', href: '#pilot-plan' },
      { label: 'Questions institutions ask', href: '#faq' },
    ],
  },
  {
    title: 'Get in touch',
    links: [{ label: 'Book a pilot session', href: '#pilot-contact' }],
    note: 'Emmanuel, Product Owner',
  },
]

export default function SiteFooter() {
  return (
    <footer>
      <div className="wrap">
        <div className="foot">
          <div className="foot-brand">
            <BrandLogo href="#top" />
            <p>An accessibility layer between people and institutions. The institution defines what is required; the customer defines what they need; Assista translates between the two.</p>
          </div>

          {COLUMNS.map((col) => (
            <nav className="foot-col" key={col.title} aria-label={col.title}>
              <h4>{col.title}</h4>
              <ul>
                {col.links.map((link) => (
                  <li key={link.label}><a href={link.href}>{link.label}</a></li>
                ))}
                {col.note && <li className="foot-note">{col.note}</li>}
              </ul>
            </nav>
          ))}
        </div>

        <div className="foot-bottom">
          <span>Assista · working name, final brand to be decided</span>
          <p>This page is a pilot proposal for discussion and does not constitute legal, regulatory, or security advice or certification.</p>
        </div>
      </div>
    </footer>
  )
}
