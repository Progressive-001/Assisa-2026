import type { NavIconName } from '../ui/atoms/NavIcon'
import { ASSISA_AGENT } from './products'
import { SOLUTIONS } from './solutions'

export type NavItem = {
  label: string
  desc: string
  to: string
  icon: NavIconName
  badge?: string
}

export type NavFeature = {
  title: string
  desc: string
  to: string
  cta: string
}

/** One set of links in a menu panel. With a `lead` (a product), the links under it are its page's parts. */
export type NavGroup = {
  lead?: NavItem
  items: NavItem[]
}

export type NavEntry =
  | { id: string; label: string; to: string }
  | { id: string; label: string; groups: NavGroup[]; feature: NavFeature; columns?: 1 | 2 }

const SOLUTION_ICONS: Record<string, NavIconName> = {
  banking: 'bank',
  insurance: 'umbrella',
  healthcare: 'health',
  telecom: 'phone',
  government: 'gov',
  utilities: 'bolt',
  education: 'school',
}

const AGENT = ASSISA_AGENT.to

export const NAV: NavEntry[] = [
  {
    // One group for each product: its name leads to its page, and its page's parts sit under it.
    id: 'products',
    label: 'Products',
    columns: 1,
    groups: [
      {
        lead: { label: ASSISA_AGENT.name, desc: ASSISA_AGENT.blurb, to: AGENT, icon: 'agent' },
        items: [
          { label: 'How it works', desc: 'From spoken words to a confirmed request', to: `${AGENT}#how`, icon: 'steps' },
          { label: 'Staff console', desc: 'Review every field, with its source', to: `${AGENT}#staff`, icon: 'console' },
          { label: 'Customer read-back', desc: 'Nothing is sent until the customer confirms', to: `${AGENT}#customer`, icon: 'check' },
          { label: 'Voice, text & touch', desc: 'Customers take part their own way', to: `${AGENT}#inputs`, icon: 'wave' },
          { label: 'Manager dashboard', desc: 'Completion, accuracy and demand by branch', to: `${AGENT}#dashboard`, icon: 'chart' },
          { label: 'Integrations', desc: 'Connects the way your institution approves', to: `${AGENT}#connect`, icon: 'plug' },
          { label: 'The conversation', desc: 'How spoken words become a filled form, with provenance', to: `${AGENT}/conversation`, icon: 'wave' },
          { label: 'Filing & tracking', desc: 'Four approved routes in, and honest status out', to: `${AGENT}/filing`, icon: 'flag' },
        ],
      },
    ],
    feature: {
      title: 'See it fill a form',
      desc: 'The real demo, playing itself: a customer explains, and Assisa Agent fills the bank’s form.',
      to: '/#demo',
      cta: 'Watch it work',
    },
  },
  {
    id: 'solutions',
    label: 'Solutions',
    columns: 2,
    groups: [
      {
        items: SOLUTIONS.map((solution) => ({
          label: solution.name,
          desc: solution.blurb,
          to: `/solutions/${solution.slug}`,
          icon: SOLUTION_ICONS[solution.slug] ?? 'flag',
          badge: solution.status === 'First pilot' ? 'First pilot' : undefined,
        })),
      },
    ],
    feature: {
      title: 'Banks first',
      desc: 'Our first pilot is branch complaint intake. Other sectors follow once it is proven.',
      to: '/solutions/banking',
      cta: 'See banking',
    },
  },
  { id: 'pilot', label: 'Pilot', to: '/pilot' },
  {
    id: 'resources',
    label: 'Resources',
    columns: 1,
    groups: [
      {
        items: [
          { label: 'Security', desc: 'What Assisa Agent may do with customer data, and what it never touches', to: '/security', icon: 'shield' },
          { label: 'FAQ', desc: 'Questions institutions ask', to: '/faq', icon: 'question' },
          { label: 'Privacy notice', desc: 'What this site and the demo do with your details', to: '/privacy', icon: 'check' },
          { label: 'Pilot guide', desc: 'Scope, timeline and what we measure', to: '/pilot', icon: 'map' },
          { label: 'Roadmap', desc: 'From banks to every institution', to: '/company#roadmap', icon: 'flag' },
        ],
      },
    ],
    feature: {
      title: 'Bring your compliance team',
      desc: 'Try Assisa Agent on one of your workflows, before anything is decided.',
      to: '/contact',
      cta: 'Plan a trial',
    },
  },
  { id: 'company', label: 'Company', to: '/company' },
]
