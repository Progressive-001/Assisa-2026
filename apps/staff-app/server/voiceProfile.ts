// Assisa's speaking voice on OpenAI: which model and which voice. Configuration only.
//
// HOW she speaks (her profile, the Pidgin accent, each line's feeling) is in one place:
// src/features/voice/instructions.ts. What she says comes from the conversation engine, the same for
// OpenAI and Gemini; the speech model reads each line exactly as written.

/** OpenAI's older speech model. Assisa now speaks with the realtime model (realtimeSpeech.ts); this
 *  one is only the fallback until OpenAI shuts it down on 6 January 2027. */
export const OPENAI_TTS_MODEL = 'gpt-4o-mini-tts'

/** Voices Assisa may use (keep in step with VOICES in src/features/voice/tts/cloudTts.ts). */
export const OPENAI_VOICES = ['marin', 'cedar', 'coral', 'sage', 'ballad', 'shimmer', 'ash', 'verse', 'gleam'] as const
/** OpenAI recommends marin and cedar for quality. Change it only after comparing the two on the same
 *  sentences (scripts/voice-compare.mjs, and the scorecard in docs/VOICE_EVALUATION.md). */
export const DEFAULT_OPENAI_VOICE = 'marin'

export const openaiVoice = (voice: string) => ((OPENAI_VOICES as readonly string[]).includes(voice) ? voice : DEFAULT_OPENAI_VOICE)
