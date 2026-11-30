import type { Lines } from '../language/lines'

// Trouble with listening, as the customer reads it under the conversation, in the conversation's own
// language. The listening code (useVoice.ts, stt/browserStt.ts) reports trouble in plain English
// sentences; a customer who chose Pidgin used to be shown those as they were. Here each one is
// matched to the line that says the same thing in their language. (A blocked microphone has its own
// small mark beside the typing box, with `micBlockedHelp`.)

type TroubleLines = Pick<Lines, 'voiceNotCaught' | 'voiceCouldntHear' | 'voiceGettingReady' | 'liveMicOff'>

/** What to show for a listening error, in the conversation's language. Anything not recognised is
 *  said as "I couldn't hear that just now…, or type your answer": true of every one of them, and
 *  never left in a language the customer did not choose. */
export function troubleSaid(error: string, T: TroubleLines): string {
  if (/^Sorry, I didn’t catch that/.test(error)) return T.voiceNotCaught
  if (/^Listening is getting ready/.test(error)) return T.voiceGettingReady
  if (/^Listening isn’t available/.test(error)) return T.liveMicOff
  return T.voiceCouldntHear
}
