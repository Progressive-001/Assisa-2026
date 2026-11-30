// Guest mode ("Try the demo" on the public site): anyone can try Assisa for a few minutes, with
// made-up details, without signing in. It runs the real assistant (AI understanding, voice,
// corrections, read-back) on a sandbox bank form.
//
// Limits: on screen, a visitor gets the paid work of two full demos (~25 messages) per visit — not a
// clock. It used to stop at 5 minutes or 15 messages, which punished anyone who read slowly, thought
// before speaking, or was on a phone in a loud room: a full demo measured at about 7.7 minutes, so
// five of them stranded a normally-paced visitor halfway through. A visitor is now stopped by work
// done, never by time spent, and only a forgotten tab is reclaimed (IDLE_MINUTES, not shown as a
// countdown). On the server, every AI and voice request from a guest carries a header, and the server
// caps guests per visitor and per day (server/guestLimits.ts), so a visitor can't run up the OpenAI
// bill by going around the screen.

/** A full demo's customer messages, measured from the dashboard's cost panel (12 understanding calls). */
export const FULL_DEMO_MESSAGES = 12
/**
 * What a visitor may spend before the demo ends: two full demos, aim and corrections included.
 * `idleMinutes` is not a countdown. It only reclaims a tab left open and forgotten, long after any
 * real conversation would have finished — a visitor who is thinking, spelling a name, or reading the
 * read-back is never timed out.
 */
export const GUEST_LIMITS = { idleMinutes: 20, messages: FULL_DEMO_MESSAGES * 2 + 1 }

// Read at the moment a request is made, so it is set before anything can ask: the demo's forms are
// a public list (server/demoForms.ts), and a guest who asks for a page with a staff's headers is
// refused — the page never arrives, and the panel sits empty.
let guest = false

/** A guest, whichever way it was set: the flag, or simply being at `/try` — the guest space is that
 *  address, so nothing asked for there can ever go out with a staff's sign-in. */
export const isGuest = () => guest || isGuestPath()

/**
 * Set the guest flag for this screen. Called as soon as a store knows it is a guest (its render, not
 * an effect afterwards: a page asked for before the flag is set goes out with a staff's headers, and
 * is refused). Never turned off by an effect's cleanup while the guest space is still on screen.
 */
export const setGuest = (on: boolean) => {
  guest = on
}

// The staff console's passcode on a public deployment (STAFF_PASSCODE on the server), kept for
// this browser tab only. Without it, the server refuses the paid services to the staff console.
const STAFF_KEY = 'assisa.staffPass'
export const staffPass = (): string => {
  try {
    return sessionStorage.getItem(STAFF_KEY) ?? ''
  } catch {
    return ''
  }
}
export const setStaffPass = (pass: string) => {
  try {
    if (pass) sessionStorage.setItem(STAFF_KEY, pass)
    else sessionStorage.removeItem(STAFF_KEY)
  } catch {
    // storage blocked: the passcode is asked again next time
  }
}

/** Does the server need the staff passcode, and is the one this tab has right? */
export async function checkStaffPass(): Promise<{ required: boolean; ok: boolean }> {
  try {
    const res = await fetch('/api/staff/check', { headers: guestHeaders() })
    if (!res.ok) return { required: false, ok: true }
    return (await res.json()) as { required: boolean; ok: boolean }
  } catch {
    return { required: false, ok: true }
  }
}

// The demo under way: its random id (the one its step counts use; nothing personal), sent with its
// paid requests so the server can add up what one demo conversation costs (server/costs.ts).
let demo = ''
export const setGuestDemo = (id: string) => {
  demo = id
}

/** Added to every AI and voice request: a guest's requests get the guest caps (and carry their
 *  demo's id); the staff console's carry its passcode (when one is set). */
export const guestHeaders = (): Record<string, string> => {
  if (guest) return demo ? { 'X-Assisa-Guest': '1', 'X-Assisa-Demo': demo } : { 'X-Assisa-Guest': '1' }
  const pass = staffPass()
  return pass ? { 'X-Assisa-Staff': pass } : {}
}

/** The guest space lives at …/try (the public site's "Try the demo" opens it). */
export const isGuestPath = (path = typeof window === 'undefined' ? '' : window.location.pathname) => /\/try\/?$/.test(path)
