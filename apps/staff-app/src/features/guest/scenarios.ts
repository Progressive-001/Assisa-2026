// Ready-made situations for "Try the demo", with made-up details, so a guest can start at once and
// never needs to type their real name, phone or account number.

export type Scenario = {
  id: string
  title: string
  /** What happened, in the guest's role. */
  story: string
  /** The amount involved, shown large on the card they pick it from. */
  amount: string
  /** Something they could say to start. */
  tryLine: string
  /** The same three, in Nigerian Pidgin (when the situation is in English). */
  pidginTitle?: string
  pidginStory?: string
  pidginLine?: string
  /** Made-up details to use when Assisa asks. */
  details: { label: string; value: string }[]
  /** Only in Nigerian Pidgin, to show Assisa understands how customers really talk. */
  pidgin?: boolean
}

export const SCENARIOS: Scenario[] = [
  {
    id: 'transfer',
    title: 'My transfer didn’t arrive',
    story: 'Yesterday you sent ₦250,000 to your brother on the mobile app. It left your account, but he never received it.',
    amount: '₦250,000',
    tryLine: 'I sent two fifty thousand to my brother yesterday on the app, but he never got it.',
    pidginTitle: 'My transfer no reach',
    pidginStory: 'Yesterday you send ₦250,000 give your brother for the mobile app. E don comot for your account, but your brother never see am.',
    pidginLine: 'I send two fifty thousand give my brother yesterday for the app, but e never reach am.',
    details: [
      { label: 'Name', value: 'Kehinde Ogundeyi' },
      { label: 'Phone', value: '0803 123 4567' },
      { label: 'Account', value: '0123456789' },
      { label: 'Address', value: '12 Allen Avenue, Ikeja, Lagos' },
    ],
  },
  {
    id: 'twice',
    title: 'I was charged twice',
    story: 'On Monday you paid ₦18,500 at a supermarket with your card, and you were debited twice.',
    amount: '₦18,500',
    tryLine: 'I paid 18,500 naira at the supermarket on Monday and they charged me two times.',
    pidginTitle: 'Dem charge me two times',
    pidginStory: 'For Monday you pay ₦18,500 for supermarket with your card, and dem remove the money two times.',
    pidginLine: 'I pay 18,500 naira for supermarket on Monday, and dem charge me two times.',
    details: [
      { label: 'Name', value: 'Adaeze Okafor' },
      { label: 'Phone', value: '0809 555 0142' },
      { label: 'Account', value: '2034567891' },
      { label: 'Address', value: '7 Ogui Road, Enugu' },
    ],
  },
  {
    id: 'atm',
    title: 'The ATM didn’t give me cash',
    story: 'This morning you tried to withdraw ₦20,000 at an ATM. Your account was debited, but no cash came out.',
    amount: '₦20,000',
    tryLine: 'The ATM took 20,000 naira from my account this morning but it did not give me the money.',
    pidginTitle: 'ATM no give me money',
    pidginStory: 'This morning you wan withdraw ₦20,000 for ATM. Dem don remove am for your account, but the ATM no bring out any cash.',
    pidginLine: 'This morning the ATM no give me money, but dem don remove 20,000 naira from my account.',
    details: [
      { label: 'Name', value: 'Musa Bello' },
      { label: 'Phone', value: '0706 222 9090' },
      { label: 'Account', value: '3019283746' },
      { label: 'Address', value: '15 Ahmadu Bello Way, Kaduna' },
    ],
  },
  {
    id: 'pidgin',
    title: 'Money comot for my account',
    story: 'Yesterday you see say ₦45,000 comot for your account, but you no send am give anybody. Tell Assisa for Pidgin, the way you go talk am.',
    amount: '₦45,000',
    tryLine: 'Na yesterday I see say 45k don commot from my account, I no send am to anybody.',
    details: [
      { label: 'Name', value: 'Chinedu Eze' },
      { label: 'Phone', value: '0812 345 6789' },
      { label: 'Account', value: '4021938475' },
      { label: 'Address', value: '21 Aba Road, Port Harcourt' },
    ],
    pidgin: true,
  },
]

/** The language the guest will speak. Assisa understands both, and answers in the one chosen. */
export type Lang = 'english' | 'pidgin'

export const LANGUAGES: { id: Lang; label: string; note: string }[] = [
  { id: 'english', label: 'English', note: 'Speak or type as you normally would.' },
  { id: 'pidgin', label: 'Pidgin', note: 'Talk to Assisa in Pidgin, and she go answer you in Pidgin.' },
]
/** Shown as "coming soon", so visitors see where it's going. */
export const LANGUAGES_SOON = [
  { label: 'Yorùbá', mark: 'YO' },
  { label: 'Igbo', mark: 'IG' },
  { label: 'Hausa', mark: 'HA' },
]

/** What the guest needs. The demo does complaints; the rest are coming. */
export const NEEDS_SOON = [
  // A person with a plus: a new account.
  { label: 'Open an account', note: 'Savings or current account.', icon: 'M15 19a6 6 0 0 0-12 0M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM19 8v6M16 11h6' },
  // A pencil: change your details.
  { label: 'Update my details', note: 'Phone number, address or email.', icon: 'M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4' },
  // A bank card.
  { label: 'Replace my card', note: 'Lost, stolen, damaged or expired.', icon: 'M3 6h18v12H3zM3 10h18M7 15h4' },
]

/** The situations offered in a language: in Pidgin, every situation (with its Pidgin line). */
export const situationsFor = (lang: Lang) => (lang === 'pidgin' ? [...SCENARIOS.filter((s) => s.pidgin), ...SCENARIOS.filter((s) => !s.pidgin)] : SCENARIOS.filter((s) => !s.pidgin))

/** The situation's title and story, in the guest's language. */
export const titleFor = (s: Scenario, lang: Lang) => (lang === 'pidgin' ? (s.pidginTitle ?? s.title) : s.title)
export const storyFor = (s: Scenario, lang: Lang) => (lang === 'pidgin' ? (s.pidginStory ?? s.story) : s.story)

/** What to try saying, in the guest's language. */
export const lineFor = (s: Scenario, lang: Lang) => (lang === 'pidgin' ? (s.pidginLine ?? s.tryLine) : s.tryLine)
