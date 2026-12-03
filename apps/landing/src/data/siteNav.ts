import type { NavIconName } from '../ui/atoms/NavIcon'
import { ASSISA_AGENT } from './products'

export type NavItem = {
  label: string
  desc: string
  to: string
  icon: NavIconName
}

export type NavFeature = {
  title: string
  desc: string
  to: string
  cta: string
}

/** One set of links in a menu panel. */
export type NavGroup = {
  items: NavItem[]
}

export type NavEntry =
  | { id: string; label: string; to: string }
  | { id: string; label: string; groups: NavGroup[]; feature: NavFeature }

// The top menu: three plain links and two short menus. The same entries make the phone menu, so the
// two cannot disagree. ("Try the demo" is the button on the right of the header; "Sign in" for staff is in the footer.)
export const NAV: NavEntry[] = [
  // One product, so no menu: the link goes straight to its page.
  { id: 'product', label: 'Product', to: ASSISA_AGENT.to },
  { id: 'solutions', label: 'Solutions', to: '/solutions' },
  { id: 'pilot', label: 'Pilot', to: '/pilot' },
  {
    id: 'resources',
    label: 'Resources',
    groups: [
      {
        items: [
          { label: 'Security', desc: 'What Assisa Agent may do with customer data, and what it never touches', to: '/security', icon: 'shield' },
          { label: 'FAQ', desc: 'Questions institutions ask', to: '/faq', icon: 'question' },
          { label: 'Privacy notice', desc: 'What this site and the demo do with your details', to: '/privacy', icon: 'check' },
        ],
      },
    ],
    feature: {
      title: 'Bring your compliance team',
      desc: 'Try Assisa Agent on one of your workflows, before anything is decided.',
      to: '/contact',
      cta: 'Discuss a pilot',
    },
  },
  {
    id: 'company',
    label: 'Company',
    groups: [
      {
        items: [
          { label: 'About', desc: 'Who we are and what we believe', to: '/company', icon: 'agent' },
          { label: 'Roadmap', desc: 'From banks to every institution', to: '/company#roadmap', icon: 'map' },
          { label: 'Contact', desc: 'Start with one workflow, in one conversation', to: '/contact', icon: 'wave' },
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
]
