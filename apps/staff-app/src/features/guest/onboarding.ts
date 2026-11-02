// What a visitor tells us after trying the demo, to plan a trial with their institution.
//
// Where these details go is not decided yet (an email to the team, a Google Sheet, a CRM…). Until it
// is, nothing is sent: the page says so honestly. Connect the destination here, in one place.

export type Onboarding = {
  institution: string
  name: string
  role: string
  email: string
  /** The request they would start with, e.g. "Transaction complaints". */
  startWith: string
  /** How many branches or locations they would trial in. */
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

/** Send the details to the team. Not connected yet: returns { sent: false } and sends nothing. */
export async function submitOnboarding(details: Onboarding): Promise<{ sent: boolean }> {
  void details
  return { sent: false }
}
