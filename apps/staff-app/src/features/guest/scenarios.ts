// Ready-made situations for "Try the demo" (the branch kiosk in demo mode), with made-up details, so
// a visitor can start at once and never needs to type their real name, phone or account number.
// Each one is in English and Nigerian Pidgin; the kiosk offers all four in both.

/** English or Nigerian Pidgin (the same as the kiosk's languages). */
type Language = 'en' | 'pcm'

export type Scenario = {
  id: string
  title: string
  /** What happened, in the visitor's role. */
  story: string
  /** The amount involved, shown large on the tile they pick it from. */
  amount: string
  /** When it happened, as the story says it (and as a visitor would answer "when?"; the same word in Pidgin). */
  when: string
  /** Something they could say to start. */
  tryLine: string
  /** The same three, in Nigerian Pidgin. */
  pidginTitle: string
  pidginStory: string
  pidginLine: string
  /** Other words for it, when the visitor says their choice instead of tapping it. */
  words: string[]
  /** Made-up details to use when Assisa asks, one at a time, each offered as a tap. Every question
   *  the demo can ask about the person is here, so the visitor never has to invent anything. */
  details: { label: 'Name' | 'Phone' | 'Account' | 'Address' | 'Email'; value: string }[]
}

export const SCENARIOS: Scenario[] = [
  {
    id: 'transfer',
    title: 'My transfer didn’t arrive',
    story: 'Yesterday you sent ₦250,000 to your brother on the mobile app. It left your account, but he never received it.',
    amount: '₦250,000',
    when: 'Yesterday',
    tryLine: 'I sent two fifty thousand to my brother yesterday on the app, but he never got it.',
    pidginTitle: 'My transfer no reach',
    pidginStory: 'Yesterday you send ₦250,000 give your brother for the mobile app. E don comot for your account, but your brother never see am.',
    pidginLine: 'I send two fifty thousand give my brother yesterday for the app, but e never reach am.',
    words: ['transfer', 'sent', 'send', 'brother', 'arrive', 'reach', 'app'],
    details: [
      { label: 'Name', value: 'Kehinde Ogundeyi' },
      { label: 'Email', value: 'kehinde.ogundeyi@example.com' },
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
    when: 'Monday',
    tryLine: 'I paid 18,500 naira at the supermarket on Monday and they charged me two times.',
    pidginTitle: 'Dem charge me two times',
    pidginStory: 'For Monday you pay ₦18,500 for supermarket with your card, and dem remove the money two times.',
    pidginLine: 'I pay 18,500 naira for supermarket on Monday, and dem charge me two times.',
    words: ['twice', 'double', 'charged', 'charge', 'supermarket', 'times'],
    details: [
      { label: 'Name', value: 'Adaeze Okafor' },
      { label: 'Email', value: 'adaeze.okafor@example.com' },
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
    when: 'This morning',
    tryLine: 'The ATM took 20,000 naira from my account this morning but it did not give me the money.',
    pidginTitle: 'ATM no give me money',
    pidginStory: 'This morning you wan withdraw ₦20,000 for ATM. Dem don remove am for your account, but the ATM no bring out any cash.',
    pidginLine: 'This morning the ATM no give me money, but dem don remove 20,000 naira from my account.',
    words: ['atm', 'cash', 'machine', 'withdraw', 'withdrawal'],
    details: [
      { label: 'Name', value: 'Musa Bello' },
      { label: 'Email', value: 'musa.bello@example.com' },
      { label: 'Phone', value: '0706 222 9090' },
      { label: 'Account', value: '3019283746' },
      { label: 'Address', value: '15 Ahmadu Bello Way, Kaduna' },
    ],
  },
  {
    id: 'unknown',
    title: 'Money I don’t recognise',
    story: 'Yesterday you saw ₦45,000 leave your account, but you didn’t send it to anybody.',
    amount: '₦45,000',
    when: 'Yesterday',
    tryLine: 'Yesterday 45,000 naira left my account, and I didn’t make that payment.',
    pidginTitle: 'Money comot for my account',
    pidginStory: 'Yesterday you see say ₦45,000 comot for your account, but you no send am give anybody.',
    pidginLine: 'Na yesterday I see say 45k don commot from my account, I no send am to anybody.',
    words: ['recognise', 'recognize', 'unknown', 'comot', 'commot', 'fraud', 'stolen', 'leave'],
    details: [
      { label: 'Name', value: 'Chinedu Eze' },
      { label: 'Email', value: 'chinedu.eze@example.com' },
      { label: 'Phone', value: '0812 345 6789' },
      { label: 'Account', value: '4021938475' },
      { label: 'Address', value: '21 Aba Road, Port Harcourt' },
    ],
  },
]

/** The situation's title, story and try-saying line, in the visitor's language. */
export const titleFor = (s: Scenario, lang: Language = 'en') => (lang === 'pcm' ? s.pidginTitle : s.title)
export const storyFor = (s: Scenario, lang: Language = 'en') => (lang === 'pcm' ? s.pidginStory : s.story)
export const lineFor = (s: Scenario, lang: Language = 'en') => (lang === 'pcm' ? s.pidginLine : s.tryLine)

/** One of the situation's made-up details. */
export const detailOf = (s: Scenario, label: Scenario['details'][number]['label']) => s.details.find((d) => d.label === label)?.value ?? ''

/** The made-up identity as form values, for a demo that should not spend five questions asking who
 *  the visitor is. The scenario already supplies a name, phone, account and address — Assisa was asking
 *  for details she had been handed when the visitor tapped the tile. Seeded as `system`, marked
 *  `checked`, because they are the demo's own facts rather than anything the customer said.
 *  Not for "use my own words": there the visitor is describing their own situation, and Assisa
 *  should still ask for the made-up details one at a time. */
export function seedIdentity(s: Scenario, at = Date.now()): Record<string, { value: string; source: 'system'; by: string; checked: true; at: number }> {
  const of = (label: Scenario['details'][number]['label']) => s.details.find((d) => d.label === label)?.value
  const seeded: Record<string, { value: string; source: 'system'; by: string; checked: true; at: number }> = {}
  const put = (key: string, value: string | undefined) => {
    if (value) seeded[key] = { value, source: 'system', by: 'Demo details', checked: true, at }
  }
  put('customerName', of('Name'))
  put('phone', of('Phone'))
  put('accountNumber', of('Account'))
  put('address', of('Address'))
  // No email: a made-up person does not need one, and "Do you have an email?" is a fair question to
  // hear Assisa ask once.
  return seeded
}
