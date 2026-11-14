// Listening rests by itself when nobody speaks for a while: Assisa stops listening (so she doesn't
// pick up other people nearby, or keep the speech service busy) and says so once. A tap on the
// customer's picture or the microphone wakes her at once. Not the same as mute, which the customer
// chooses; any new question from Assisa, or any word from the customer, starts the wait again.

/** Nobody spoke, and Assisa asked nothing new, for this long: listening rests. */
export const LISTEN_REST_MS = 2 * 60_000

/** Time to rest: the last word from either side was `LISTEN_REST_MS` ago or more. */
export const restDue = (lastActivity: number, now = Date.now()) => lastActivity > 0 && now - lastActivity >= LISTEN_REST_MS
