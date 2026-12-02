import { guestHeaders, isGuestPath, setGuest } from '../../../staff-app/src/features/guest/guest';

/**
 * The headers of this screen's own calls to the staff app's voice and understanding services.
 *
 * Only the public demo says it is a guest. On the demo's page the staff app's store has already turned the marker on
 * (and added the demo's id); on the standalone page (also at an address ending in /try) it is turned on here. On the
 * branch kiosk the page is not the demo, so the marker is NEVER set: it is permanent for the page, and every later
 * request of the kiosk (saving a form included) would be refused as a guest's. The kiosk's calls carry what the staff
 * app's own voice carries (its passcode, when there is one).
 */
export function voiceHeaders(): Record<string, string> {
  if (isGuestPath()) setGuest(true);
  return guestHeaders();
}
