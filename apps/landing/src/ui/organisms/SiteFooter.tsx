import { STAFF_APP_URL } from '../../app/config'
import Link from '../atoms/Link'
import BrandLogo from '../molecules/BrandLogo'

const COLUMNS = [
  {
    title: 'Product',
    links: [
      { label: 'Overview', to: '/product' },
      { label: 'The conversation', to: '/product/conversation' },
      { label: 'Filing & tracking', to: '/product/filing' },
      { label: 'How it works', to: '/product#how' },
      { label: 'Live demo', to: '/' },
      { label: 'Integrations', to: '/product#connect' },
      { label: 'Security', to: '/security' },
    ],
  },
  {
    title: 'Solutions',
    links: [
      { label: 'Banking', to: '/solutions/banking' },
      { label: 'Insurance', to: '/solutions/insurance' },
      { label: 'Healthcare', to: '/solutions/healthcare' },
      { label: 'Government', to: '/solutions/government' },
      { label: 'All sectors', to: '/solutions' },
    ],
  },
  {
    title: 'Company',
    links: [
      { label: 'Home', to: '/' },
      { label: 'About', to: '/company' },
      { label: 'Roadmap', to: '/company#roadmap' },
      { label: 'Pilot programme', to: '/pilot' },
      { label: 'FAQ', to: '/faq' },
      { label: 'Contact', to: '/contact' },
    ],
  },
]

export default function SiteFooter() {
  return (
    <footer>
      <div className="wrap">
        <div className="foot">
          <div className="foot-brand">
            <BrandLogo to="/" />
            <p>An accessibility layer between people and institutions. The institution defines what is required; the customer explains what they need; Assisa translates between the two.</p>
            <a className="foot-signin" href={STAFF_APP_URL}>Staff sign in</a>
          </div>

          {COLUMNS.map((col) => (
            <nav className="foot-col" key={col.title} aria-label={col.title}>
              <h4>{col.title}</h4>
              <ul>
                {col.links.map((link) => (
                  <li key={link.label}><Link to={link.to}>{link.label}</Link></li>
                ))}
              </ul>
            </nav>
          ))}
        </div>

        <div className="foot-bottom">
          <span className="foot-legal">
            © 2026 Assisa
            <Link to="/privacy">Privacy notice</Link>
          </span>
          <p>This site describes a product preparing for its first pilot. It does not constitute legal, regulatory, or security advice or certification.</p>
        </div>
      </div>
    </footer>
  )
}
