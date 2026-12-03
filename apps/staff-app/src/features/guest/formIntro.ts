// What Assisa says about a form before she asks the first question: what it is, what it is for and
// roughly how long it takes. It holds no customer words, so the screen may say it with the cloud voice.

export type FormIntro = { en: string; pcm: string }

/** The two forms Assisa knows well. Any other form gets the plain introduction by its title. */
const COMPLAINT_ID = 'txn-complaint'
const ACCOUNT_OPENING_ID = 'sample-account-opening-v1'

/** About a quarter of a minute per question, rounded, and never less than one minute. */
export const minutesFor = (questions: number) => Math.max(1, Math.round(questions / 4))

/** A sentence ends with a full stop; the reader's stand-in summary says nothing, so it is left out. */
const sentence = (text: string | undefined) => {
  const t = (text ?? '').replace(/\s+/g, ' ').trim()
  if (!t || /^uploaded form\.?$/i.test(t)) return ''
  return /[.!?]$/.test(t) ? t : `${t}.`
}

/**
 * `questions` is the number of questions the customer will really be asked (not office-only or staff
 * boxes). `title` is the form's own name. For an uploaded form of any kind, `institution` and `summary`
 * are what the form reader found on the blank form: whose form it is and one plain sentence on what it is for.
 */
export function formIntro(
  form: { id: string; title: string; institution?: string | null; summary?: string },
  questions: number
): FormIntro {
  const n = Math.max(1, questions)
  const m = minutesFor(n)
  const minutes = `${m} ${m === 1 ? 'minute' : 'minutes'}`
  if (form.id === COMPLAINT_ID) {
    return {
      en: `This is Sandbox Bank's complaint form. It records what went wrong with your money so the bank can look into it. I'll ask about ${n} short questions; it takes about ${minutes}. Let's start.`,
      pcm: `Na Sandbox Bank complaint form be dis. E dey write wetin happen to your money so the bank fit check am. I go ask you like ${n} short questions; e no pass ${minutes}. Make we start.`,
    }
  }
  if (form.id === ACCOUNT_OPENING_ID) {
    return {
      en: `This is Sandbox Bank's account-opening form. It's how you open a new account. I'll ask about ${n} questions: your details, contact, work and next of kin. About ${minutes}. Let's start.`,
      pcm: `Na Sandbox Bank form for open account be dis. I go ask you like ${n} questions: your details, how we fit reach you, your work and your next of kin. E no pass ${minutes}. Make we start.`,
    }
  }
  const title = form.title.trim().replace(/^the\s+/i, '') || 'form'
  const institution = (form.institution ?? '').trim()
  // "First Bank's account opening form", unless the title already names the bank.
  const owned = institution && !title.toLowerCase().includes(institution.toLowerCase())
  const whose = owned ? `${institution}'s ${title}` : `the ${title}`
  const pcmWhose = owned ? `${institution} ${title}` : title
  const about = sentence(form.summary)
  const asked = n === 1 ? 'one question' : `about ${n} questions, one at a time`
  const pcmAsked = n === 1 ? 'one question' : `like ${n} questions, one by one`
  return {
    en: `This is ${whose}.${about ? ` ${about}` : ''} I'll ask ${asked}; it takes about ${minutes}. Let's start.`,
    pcm: `Na ${pcmWhose} be dis.${about ? ` Wetin e dey for: ${about}` : ''} I go ask you ${pcmAsked}; e no pass ${minutes}. Make we start.`,
  }
}
