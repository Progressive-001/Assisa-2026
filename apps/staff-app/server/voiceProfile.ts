// Assisa's speaking voice on OpenAI: which model and voice, and how she delivers a line.
//
// Only the delivery lives here. What Assisa says (questions, values, corrections, rules) comes from
// the conversation engine, the same for OpenAI and Gemini, and this never changes a word or a value.
// The text-to-speech model reads each line exactly as written; it doesn't decide, ask or interpret.

/** OpenAI's older speech model. Assisa now speaks with the realtime model (realtimeSpeech.ts); this
 *  one is only the fallback until OpenAI shuts it down on 6 January 2027. */
export const OPENAI_TTS_MODEL = 'gpt-4o-mini-tts'

/** Voices Assisa may use (keep in step with VOICES in src/features/voice/tts/cloudTts.ts). */
export const OPENAI_VOICES = ['marin', 'cedar', 'coral', 'sage', 'ballad', 'shimmer', 'ash', 'verse', 'gleam'] as const
/** OpenAI recommends marin and cedar for quality. */
export const DEFAULT_OPENAI_VOICE = 'marin'

/** Who Assisa sounds like, line after line. Change it here only (and bump CACHE in cloudTts.ts). */
export const ASSISA_VOICE_PROFILE = [
  'Voice: Assisa, a warm, experienced customer-care officer at a Nigerian bank, talking to a customer face to face across the counter. A clear, warm adult voice: calm, patient, respectful and quietly confident, with a gentle smile in it.',
  'Accent: natural Nigerian English. Never exaggerate it.',
  'Delivery: a real person in a real conversation, not a phone menu, a news presenter or a recorded announcement. Natural sentence endings, subtle rises and falls in pitch, natural breaths between phrases, small pauses after "Okay", "Alright" and "So". A measured pace that an older customer can follow comfortably, without sounding slow.',
  'Important details: slow down slightly for names, amounts, dates and numbers, and say them clearly. Numbers written digit by digit are read digit by digit. Say every word exactly as written: never change, round or skip a value.',
  'Feeling: brief, sincere warmth. Never over-enthusiastic, never stern, never impatient, even when the customer repeats themselves or corrects something.',
  'Consistency: this is one person speaking throughout one conversation. Keep exactly the same voice, accent, pitch, speed and loudness in every line; only the warmth may shift a little with the feeling below. Never act or change character.',
]

/** The accent when the customer chose Nigerian Pidgin, in place of the English one. */
export const PIDGIN_ACCENT =
  'Language and accent: the line is in Nigerian Pidgin. Speak it the way a respectful Lagos bank officer speaks Pidgin to a customer: relaxed, natural and warm, with a Nigerian accent and rhythm. Say Pidgin words as Nigerians say them ("wetin", "abeg", "dey", "una", "no wahala"), never as British or American English. Never exaggerate it or make it comic.'

/** How Gemini is told the same (its style note is short). */
export const PIDGIN_STYLE = 'speaking natural, respectful Nigerian Pidgin with a Nigerian accent'

/** The instructions for one line: Assisa's profile, the line's feeling (tone.ts) and how to say any names in it.
 *  `language`: 'pcm' when the conversation is in Nigerian Pidgin. */
export function openaiInstructions(style = '', pronounce = '', language = 'en'): string {
  const profile = language === 'pcm' ? ASSISA_VOICE_PROFILE.map((line) => (line.startsWith('Accent:') ? PIDGIN_ACCENT : line)) : ASSISA_VOICE_PROFILE
  return [...profile, style && `Feeling for this line (subtle): ${style}.`, pronounce && `Pronunciation: ${pronounce}`]
    .filter(Boolean)
    .join(' ')
}

export const openaiVoice = (voice: string) => ((OPENAI_VOICES as readonly string[]).includes(voice) ? voice : DEFAULT_OPENAI_VOICE)
