// Listening on the device (Whisper, in the browser): what it can and can't do, kept apart from the
// microphone so it can be tested.
//
// It is the only listening in Bank Privacy Mode (features/privacy/bankMode.ts): a customer's voice
// never leaves the tablet. That is a real trade: the model that fits on a tablet is small.

/** The languages on-device listening can follow. The model is English only (whisper-base.en): it
 *  hears Nigerian English, less well than the cloud service did, and it does NOT follow Nigerian
 *  Pidgin. So in Pidgin, where listening must stay on the device, the conversation is by typing and
 *  tapping (Assisa still speaks Pidgin, and understands typed Pidgin). Add a language here only when
 *  a model that really follows it is in place. */
export const ON_DEVICE_LANGUAGES: readonly string[] = ['en']

/** Does on-device listening follow this language? (None given: English.) */
export const hearsOnDevice = (language?: string) => ON_DEVICE_LANGUAGES.includes(language || 'en')

/** The longest one answer may take to turn into words on the device: a short answer takes a second
 *  or two on a good tablet, and several on a weak one. Past this it is given up on. */
export const onDeviceWaitMs = (samples: number, rate = 16000) => 20000 + Math.round((samples / rate) * 4000)

/** The public demo's wait ("on this device if it can"): short, because past it the same recording goes to the
 *  cloud at once and nothing is lost. About 4 s plus 1.5 s for each second of audio. The bank keeps the long wait above. */
export const autoWaitMs = (samples: number, rate = 16000) => 4000 + Math.round((samples / rate) * 1500)

/** Answers that took too long, one after another; two running and the device is too slow to hold a
 *  conversation by voice (for the rest of the visit: it won't get faster). */
export type SlowCount = { inARow: number; tooSlow: boolean }
export const TOO_SLOW_AFTER = 2

export function slowOnDevice(count: SlowCount, slow: boolean): SlowCount {
  if (count.tooSlow) return count
  if (!slow) return { inARow: 0, tooSlow: false }
  const inARow = count.inARow + 1
  return { inARow, tooSlow: inARow >= TOO_SLOW_AFTER }
}

/** Whisper sometimes "hears" sound effects in silence, like "[BLANK_AUDIO]" or "(music)". */
export const cleanTranscript = (text: string) => text.replace(/\[[^\]]*\]|\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim()
