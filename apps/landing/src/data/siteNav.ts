import type { NavIconName } from '../ui/atoms/NavIcon'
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

export type NavEntry =
  | { id: string; label: string; to: string }
  | { id: string; label: string; items: NavItem[]; feature: NavFeature; columns?: 1 | 2 }

const SOLUTION_ICONS: Record<string, NavIconName> = {
  banking: 'bank',
  insurance: 'umbrella',
  healthcare: 'health',
  telecom: 'phone',
  government: 'gov',
  utilities: 'bolt',
  education: 'school',
}

export const NAV: NavEntry[] = [
  {
    id: 'product',
    label: 'Product',
    columns: 1,
    items: [
      { label: 'The conversation', desc: 'How spoken words become a filled form, with provenance', to: '/product/conversation', icon: 'wave' },
      { label: 'Filing & tracking', desc: 'Four approved routes in, and honest status out', to: '/product/filing', icon: 'flag' },
      { label: 'How it works', desc: 'From spoken words to a confirmed request', to: '/product#how', icon: 'steps' },
      { label: 'Staff console', desc: 'Review every field, with its source', to: '/product#staff', icon: 'console' },
      { label: 'Customer read-back', desc: 'Nothing is sent until the customer confirms', to: '/product#customer', icon: 'check' },
      { label: 'Voice, text & touch', desc: 'Customers take part their own way', to: '/product#inputs', icon: 'wave' },
      { label: 'Manager dashboard', desc: 'Completion, accuracy and demand by branch', to: '/product#dashboard', icon: 'chart' },
      { label: 'Integrations', desc: 'Connects the way your institution approves', to: '/product#connect', icon: 'plug' },
    ],
    feature: {
      title: 'Watch the agent at work',
      desc: 'A live, interactive demo: a customer explains, Assisa fills the form.',
      to: '/',
      cta: 'Try the demo',
    },
  },
  {
    id: 'solutions',
    label: 'Solutions',
    columns: 2,
    items: SOLUTIONS.map((solution) => ({
      label: solution.name,
      desc: solution.blurb,
      to: `/solutions/${solution.slug}`,
      icon: SOLUTION_ICONS[solution.slug] ?? 'flag',
      badge: solution.status === 'First pilot' ? 'First pilot' : undefined,
    })),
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
    items: [
      { label: 'Security', desc: 'What Assisa may do with customer data, and what it never touches', to: '/security', icon: 'shield' },
      { label: 'FAQ', desc: 'Questions institutions ask', to: '/faq', icon: 'question' },
      { label: 'Privacy notice', desc: 'What this site and the demo do with your details', to: '/privacy', icon: 'check' },
      { label: 'Pilot guide', desc: 'Scope, timeline and what we measure', to: '/pilot', icon: 'map' },
      { label: 'Roadmap', desc: 'From banks to every institution', to: '/company#roadmap', icon: 'flag' },
    ],
    feature: {
      title: 'Bring your compliance team',
      desc: 'Try Assisa on one of your workflows, before anything is decided.',
      to: '/contact',
      cta: 'Plan a trial',
    },
  },
  { id: 'company', label: 'Company', to: '/company' },
]
