// Guest mode ("Try the demo" on the public site): anyone can try Assisa for a few minutes, with
// made-up details, without signing in. It runs the real assistant (AI understanding, voice,
// corrections, read-back) on a sandbox bank form.
//
// Limits: on screen, 5 minutes or 15 messages per visit. On the server, every AI and voice request
// from a guest carries a header, and the server caps guests per visitor and per day
// (server/guestLimits.ts), so a visitor can't run up the OpenAI bill by going around the screen.

export const GUEST_LIMITS = { minutes: 5, messages: 15 }

let guest = false

export const isGuest = () => guest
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
