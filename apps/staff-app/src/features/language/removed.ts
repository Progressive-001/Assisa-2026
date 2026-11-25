import type { Lines } from './lines'

// A PIN, an OTP, a card number, a BVN or a NIN is taken out of what the customer said before
// anything else sees it (assistant/understand.ts), and a marker is left where it was:
// "[removed: secret]", "[removed: card number]", "[removed: possible BVN/NIN]". The marker says
// which kind, for the staff and the record. The customer, in their own message on the screen, reads
// plainer and kinder words instead, in the language of the conversation: "[removed for your safety]".

/** A marker left where a secret was taken out. */
const REMOVED = /\[removed: [^\]\n]+\]/g

/** The customer's words as they read them back: each marker in plain, kind words, in their language.
 *  Nothing else in the message is touched, and what is kept on the request is not changed. */
export const removedKindly = (text: string, T: Pick<Lines, 'removedForSafety'>): string => text.replace(REMOVED, `[${T.removedForSafety}]`)
