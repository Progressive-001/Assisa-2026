// Bank Privacy Mode, as the browser knows it (the server decides, and enforces it: server/bankPrivacy.ts).
//
// In a signed-in session on a deployment in Bank Privacy Mode, nothing a customer says or gives
// leaves for an outside service: listening and understanding happen on the device, and the outside
// voice is asked only for approved fixed lines. Where her fixed lines don't cover what was said, a
// reply may be written from a DE-IDENTIFIED sentence (no values: features/assistant/converse.ts). The browser follows the same rules so that it never
// asks for what the server would refuse (which would only cost the customer a pause).
//
// "Try the demo" visitors are never in it: their details are made up, and the demo works as before
// wherever it is open.

import { isGuest } from '../guest/guest'

type Told = { bank: boolean; demoOpen: boolean; replies?: boolean }

/** What the server's status answer said; null until it has been asked. */
let told: Told | null = null

/** For tests, and for the status answer (features/voice/tts/cloudTts.ts). */
export const setServerPrivacy = (next: Told | null) => {
  told = next
}

/** What the status answer says. Not said (an older server): no Bank Privacy Mode, and the demo
 *  open. No answer at all (the server couldn't be reached): not known, which is null. */
export function privacyFromStatus(status: unknown): Told | null {
  if (!status || typeof status !== 'object') return null
  const s = status as { privacy?: { bank?: unknown; replies?: unknown }; demo?: { open?: unknown } }
  return { bank: s.privacy?.bank === true, demoOpen: s.demo?.open !== false, replies: s.privacy?.replies === true }
}

/** Has the server been asked yet? Until it has, nothing may be sent out on a guess. */
export const privacyKnown = () => told !== null

/** This session is in Bank Privacy Mode: a signed-in session, on a deployment that has it on. */
export const bankPrivacyMode = () => !isGuest() && !!told?.bank

/** What the browser could send out without the server in between (the browser's own speech
 *  recognition, an online voice of the browser's) is held back for a signed-in session in Bank
 *  Privacy Mode, and also while it isn't known: never on a guess. */
export const mustStayOnDevice = () => !isGuest() && (told === null || told.bank)

/** Bank Privacy Mode's conversation path (features/assistant/converse.ts): a reply in her words,
 *  from a de-identified sentence, when her fixed lines don't cover what the customer said. */
export const privateRepliesOn = () => bankPrivacyMode() && told?.replies === true

/** "Try the demo" may be used on this deployment (true until the server says otherwise). */
export const guestDemoOpen = () => told?.demoOpen !== false
