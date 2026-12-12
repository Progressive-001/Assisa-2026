// Gives the form screen (apps/form-first) Assisa's recorded voice for the customer's own numbers, so
// they are said on the device, in her voice: never by the cloud, never by the browser's own voice.

import type { NumbersVoice } from '../../../../form-first/src/lib/numbersVoice'
import { loadNumbers, numbersSound } from '../voice/readAloud/numbers'

export const numbersVoice: NumbersVoice = {
  prepare: (language) => void loadNumbers(language).catch(() => undefined),
  sound: numbersSound,
}
