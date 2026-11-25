// Has the customer walked away from the kiosk? If so their form is hidden at once and "Are you still
// there?" asked, then everything is wiped (the next person in the hall must never see it). But it
// must never cut in on someone who is there: Assisa speaking, the customer's own voice, a touch, a
// key and a new message all mean somebody is; and reading the read-back is slow and quiet, so it
// gets longer. Pure: nothing here touches React.

import { HELP_WAIT_MS, READING_MS, STILL_THERE_MS, VOICE_CAP_MS } from './kiosk'

/** What the kiosk knows about who is at it, beyond the last touch, key or message. */
export type Presence = {
  /** Assisa is speaking (or has lines still to say): since when. */
  speakingSince?: number
  /** The customer's voice is being heard: since when. */
  hearingSince?: number
  /** The read-back is open: they are reading and checking their details. */
  reading?: boolean
  /** They have gone to fetch a staff member: the form is hidden already, and waits for them. */
  helping?: boolean
}

/** How long the kiosk may sit with no touch, key, voice or message before it asks. */
export function quietLimit(p: Presence): number {
  return p.helping ? HELP_WAIT_MS : p.reading ? READING_MS : STILL_THERE_MS
}

/** A voice counts as someone being there, but not for ever: one that never stops is a fault (or the
 *  hall's noise), and must not keep a form on show. */
const voiceOn = (now: number, since: number | undefined) => since !== undefined && now - since < VOICE_CAP_MS

/** `lastActive`: the last touch, key, message, or the end of anybody's speaking. */
export function leftAlone(now: number, lastActive: number, p: Presence): boolean {
  if (voiceOn(now, p.speakingSince) || voiceOn(now, p.hearingSince)) return false
  return now - lastActive > quietLimit(p)
}
