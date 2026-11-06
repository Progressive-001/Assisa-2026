// What a visitor tells us after trying the demo, to get their institution started. Sent to the
// server's contact endpoint, which emails it to the team (server/contact.ts).

export type Onboarding = {
  institution: string
  name: string
  role: string
  email: string
  /** The request they would start with, e.g. "Transaction complaints". */
  startWith: string
  /** How many branches or locations they would start in. */
  locations: string
}

export const START_WITH = ['Transaction complaints', 'Account opening', 'Updating customer details', 'Insurance claims', 'Patient registration', 'Something else']

/** Basic checks before the details could be sent. Returns the problems, if any. */
export function checkOnboarding(d: Onboarding): string[] {
  const problems: string[] = []
  if (!d.institution.trim()) problems.push('Please add your institution.')
  if (!d.name.trim()) problems.push('Please add your name.')
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email.trim())) problems.push('Please add a work email we can reply to.')
  return problems
}

/** Send the details to the team. `sent: false` when they didn't arrive (offline, or not set up). */
/** `took`: how long since the form appeared, in ms (a form sent at once is taken for a spam bot). */
export async function submitOnboarding(details: Onboarding, took: number): Promise<{ sent: boolean }> {
  try {
    const response = await fetch('/api/contact', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: 'get-started', ...details, page: 'Try the demo', took }),
    })
    return { sent: response.ok }
  } catch {
    return { sent: false }
  }
}
