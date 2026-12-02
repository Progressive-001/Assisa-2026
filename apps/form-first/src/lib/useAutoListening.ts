// The demo's "on this device if it can" (lib/autoListening.ts) as a hook for the form screen.
import { useEffect, useState } from 'react';
import { hearsOnDevice } from '../../../staff-app/src/features/voice/stt/onDevice';
import { autoWhere, decideAutoListening, subscribeAuto } from './autoListening';
import type { Language } from '../types/form';
import type { ListenMode } from './onDeviceListening';

/**
 * Where recordings are turned into words on the public demo. The cloud until the device has proved itself, and for
 * good if it is not capable. The decision starts once, in the background, when the screen opens (after the Start
 * tap), and only where the device's model can follow the visitor's language: it is English only, so in Pidgin the
 * cloud listens and nothing is downloaded. `enabled` is false for any other `listen`.
 */
export function useAutoListening(enabled: boolean, language: Language): { where: ListenMode } {
  const [where, setWhere] = useState<ListenMode>(autoWhere());
  useEffect(() => {
    if (!enabled) return;
    setWhere(autoWhere());
    return subscribeAuto(() => setWhere(autoWhere()));
  }, [enabled]);
  const english = hearsOnDevice(language);
  useEffect(() => {
    if (enabled && english) void decideAutoListening();
  }, [enabled, english]);
  // In Pidgin, the cloud: whatever was decided for English.
  return { where: enabled && english ? where : 'cloud' };
}
