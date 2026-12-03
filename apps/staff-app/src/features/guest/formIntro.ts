// What Assisa says about a form before she asks the first question: what it is, what it is for and
// roughly how long it takes. It holds no customer words, so the screen may say it with the cloud voice.

export type FormIntro = { en: string; pcm: string }

/** The two forms Assisa knows well. Any other form gets the plain introduction by its title. */
const COMPLAINT_ID = 'txn-complaint'
const ACCOUNT_OPENING_ID = 'sample-account-opening-v1'

/** About a quarter of a minute per question, rounded, and never less than one minute. */
export const minutesFor = (questions: number) => Math.max(1, Math.round(questions / 4))

/**
 * `questions` is the number of questions the customer will really be asked (not office-only or staff
 * boxes). `title` is the form's own name, used for a form that has no words of its own here.
 */
export function formIntro(form: { id: string; title: string }, questions: number): FormIntro {
  const n = Math.max(1, questions)
  const m = minutesFor(n)
  if (form.id === COMPLAINT_ID) {
    return {
      en: `This is Sandbox Bank's complaint form. It records what went wrong with your money so the bank can look into it. I'll ask about ${n} short questions; it takes about ${m} ${m === 1 ? 'minute' : 'minutes'}. Let's start.`,
      pcm: `Na Sandbox Bank complaint form be dis. E dey write wetin happen to your money so the bank fit check am. I go ask you like ${n} short questions; e no pass ${m} ${m === 1 ? 'minute' : 'minutes'}. Make we start.`,
    }
  }
  if (form.id === ACCOUNT_OPENING_ID) {
    return {
      en: `This is Sandbox Bank's account-opening form. It's how you open a new account. I'll ask about ${n} questions: your details, contact, work and next of kin. About ${m} ${m === 1 ? 'minute' : 'minutes'}. Let's start.`,
      pcm: `Na Sandbox Bank form for open account be dis. I go ask you like ${n} questions: your details, how we fit reach you, your work and your next of kin. E no pass ${m} ${m === 1 ? 'minute' : 'minutes'}. Make we start.`,
    }
  }
  const title = form.title.trim() || 'your form'
  return {
    en: `This is ${title}. I'll ask about ${n} questions, one at a time. Let's start.`,
    pcm: `Na ${title} be dis. I go ask you like ${n} questions, one by one. Make we start.`,
  }
}
