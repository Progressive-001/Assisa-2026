// Feedback after "Try the demo": did Assisa work, would it help, and what should we improve. Sent
// to the server, which emails it to the team (server/feedback.ts). Nothing the guest said in the
// demo goes with it: only their answers and a few counts about the demo.

export type Worked = 'yes' | 'partly' | 'no'
export type Helps = 'yes' | 'maybe' | 'no'
export type Who = 'bank-staff' | 'customer' | 'other'
export type Ended = 'finished' | 'time' | 'messages' | 'early'

export type FeedbackAnswers = { worked?: Worked; helps?: Helps; who?: Who; note: string; email: string }
export type DemoFacts = { ended: Ended; details: number; messages: number; seconds: number; situation: string }

export const WORKED_CHOICES: { value: Worked; label: string }[] = [
  { value: 'yes', label: 'Yes' },
  { value: 'partly', label: 'Partly' },
  { value: 'no', label: 'No' },
]
export const HELPS_CHOICES: { value: Helps; label: string }[] = [
  { value: 'yes', label: 'Yes' },
  { value: 'maybe', label: 'Maybe' },
  { value: 'no', label: 'No' },
]
export const WHO_CHOICES: { value: Who; label: string }[] = [
  { value: 'bank-staff', label: 'I work at a bank' },
  { value: 'customer', label: 'I’m a bank customer' },
  { value: 'other', label: 'Something else' },
]

/** Basic check before sending. Returns the problem, if any. */
export function checkFeedback(a: FeedbackAnswers): string | undefined {
  if (!a.worked) return 'Please choose Yes, Partly or No first.'
  const email = a.email.trim()
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return 'That email address doesn’t look right. You can leave it empty.'
  return undefined
}

// (globalThis, not window: the tests read this file without the browser's types.)
const device = () => ((globalThis as { matchMedia?: (q: string) => { matches: boolean } }).matchMedia?.('(max-width: 760px)').matches ? 'phone' : 'computer')

/** Send the feedback. `took`: how long since the questions appeared, in ms (spam check).
 *  `error` is the server's reason when it says one (a bad email, too many this hour). */
export async function submitFeedback(answers: FeedbackAnswers, demo: DemoFacts, took: number): Promise<{ sent: boolean; error?: string }> {
  try {
    const response = await fetch('/api/feedback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...answers, demo: { ...demo, device: device() }, took }),
    })
    if (response.ok) return { sent: true }
    const body = (await response.json().catch(() => ({}))) as { error?: string }
    // A reason worth showing (a bad email, too many this hour); else the general message.
    return { sent: false, error: response.status === 400 || response.status === 429 ? body.error : undefined }
  } catch {
    return { sent: false }
  }
}
