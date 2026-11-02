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

/** Added to every AI and voice request a guest makes, so the server applies the guest caps. */
export const guestHeaders = (): Record<string, string> => (guest ? { 'X-Assisa-Guest': '1' } : {})

/** The guest space lives at …/try (the public site's "Try the demo" opens it). */
export const isGuestPath = (path = typeof window === 'undefined' ? '' : window.location.pathname) => /\/try\/?$/.test(path)
