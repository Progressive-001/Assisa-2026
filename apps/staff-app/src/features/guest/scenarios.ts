// Ready-made situations for "Try the demo", with made-up details, so a guest can start at once and
// never needs to type their real name, phone or account number.

export type Scenario = {
  id: string
  title: string
  /** What happened, in the guest's role. */
  story: string
  /** Something they could say to start. */
  tryLine: string
  /** Made-up details to use when Assisa asks. */
  details: { label: string; value: string }[]
  /** Played in Nigerian Pidgin, to show Assisa understands how customers really talk. */
  pidgin?: boolean
}

export const SCENARIOS: Scenario[] = [
  {
    id: 'transfer',
    title: 'My transfer didn’t arrive',
    story: 'Yesterday you sent ₦250,000 to your brother on the mobile app. It left your account, but he never received it.',
    tryLine: 'I sent two fifty thousand to my brother yesterday on the app, but he never got it.',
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
    tryLine: 'I paid 18,500 naira at the supermarket on Monday and they charged me two times.',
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
    tryLine: 'The ATM took 20,000 naira from my account this morning but it did not give me the money.',
    details: [
      { label: 'Name', value: 'Musa Bello' },
      { label: 'Phone', value: '0706 222 9090' },
      { label: 'Account', value: '3019283746' },
      { label: 'Address', value: '15 Ahmadu Bello Way, Kaduna' },
    ],
  },
  {
    id: 'pidgin',
    title: 'Money comot from my account',
    story: 'Yesterday you saw that ₦45,000 left your account, but you didn’t send it to anybody. Tell Assisa in Pidgin, the way you’d say it.',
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
