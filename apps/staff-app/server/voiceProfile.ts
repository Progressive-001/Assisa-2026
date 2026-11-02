// Assisa's speaking voice on OpenAI: which model and voice, and how she delivers a line.
//
// Only the delivery lives here. What Assisa says (questions, values, corrections, rules) comes from
// the conversation engine, the same for OpenAI and Gemini, and this never changes a word or a value.
// The text-to-speech model reads each line exactly as written; it doesn't decide, ask or interpret.

/** OpenAI's expressive speech model: it follows tone, accent and pace instructions.
 *  OpenAI retires it on 6 January 2027 (its realtime models replace it; not a drop-in change). */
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

/** The instructions for one line: Assisa's profile, the line's feeling (tone.ts) and how to say any names in it. */
export function openaiInstructions(style = '', pronounce = ''): string {
  return [...ASSISA_VOICE_PROFILE, style && `Feeling for this line (subtle): ${style}.`, pronounce && `Pronunciation: ${pronounce}`]
    .filter(Boolean)
    .join(' ')
}

export const openaiVoice = (voice: string) => ((OPENAI_VOICES as readonly string[]).includes(voice) ? voice : DEFAULT_OPENAI_VOICE)
