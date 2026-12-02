// The standalone page (/try on this app's own address) as a safety net for Bank Privacy Mode.
//
// A bank's kiosk uses the screen in the staff app's own page (listening on the tablet, see
// onDeviceListening.ts). This standalone page has no listening of its own on a tablet, so wherever the server
// says it is in Bank Privacy Mode, or cannot be asked, the page takes typing only: no microphone, no listening in
// the cloud, no hosted understanding. Only a server that answers and says it is not in that mode gets the cloud
// listening of the public demo.

import { privacyFromStatus } from '../../../staff-app/src/features/privacy/bankMode';
import type { ListenMode } from './onDeviceListening';

export type StandaloneMode = { listen: ListenMode; bank: boolean };

/** `status`: what `/api/voice/status` answered, or null when it could not be asked. */
export function standaloneListen(status: unknown): StandaloneMode {
  const told = privacyFromStatus(status);
  // Not known (the server could not be reached): nothing leaves on a guess.
  if (!told) return { listen: 'on-device', bank: false };
  return { listen: told.bank ? 'on-device' : 'cloud', bank: told.bank };
}

/** Ask the server once. Never throws: a server that cannot be reached is `null`. */
export async function askServerMode(fetcher: typeof fetch = fetch): Promise<StandaloneMode> {
  try {
    const res = await fetcher('/api/voice/status', { signal: AbortSignal.timeout(5_000) });
    return standaloneListen(res.ok ? await res.json() : null);
  } catch {
    return standaloneListen(null);
  }
}
