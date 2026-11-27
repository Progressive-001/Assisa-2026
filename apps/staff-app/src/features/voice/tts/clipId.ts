// How one spoken line is named: by its words, its voice and its delivery. The same name is used for
// the copy kept on a device, and for a recording that ships with the app (public/voice), so both are
// found without asking the voice service again.

/** The voice's version. Bump it whenever the voice's direction changes (src/features/voice/
 *  instructions.ts), so lines saved or recorded earlier aren't played beside freshly made ones in a
 *  different style. v6: listening sounds, contractions and feeling by moment (26 Nov 2026). */
export const VOICE_VERSION = 'assisa-voice-v6'

/** The delivery of one language other than English, when only that one changes: bump it (not
 *  VOICE_VERSION) so only that language's saved, cached and recorded lines are made again, and the
 *  English ones keep playing. 'pcm-2': Nigerian Pidgin's own direction (PIDGIN_DELIVERY in instructions.ts). */
export const LANGUAGE_VOICE: Readonly<Record<string, string>> = { pcm: 'pcm-2' }

/** The version a line's audio is asked for and cached under (the CDN's copy is kept by it). */
export const voiceVersion = (language = '') => (LANGUAGE_VOICE[language] ? `${VOICE_VERSION}.${LANGUAGE_VOICE[language]}` : VOICE_VERSION)

/** A short, stable id for some text. */
function hash(s: string) {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193)
  return (h >>> 0).toString(36) + s.length.toString(36)
}

/** The id of a line's audio. `language`: 'pcm' for Nigerian Pidgin; empty for English (English lines
 *  keep the ids they always had, so audio saved earlier still plays). A language's own delivery
 *  version (LANGUAGE_VOICE) is part of its ids. */
export function clipId(provider: string, voice: string, style: string, pronounce: string, language: string, text: string): string {
  const lang = language ? `${language}|${LANGUAGE_VOICE[language] ? `${LANGUAGE_VOICE[language]}|` : ''}` : ''
  return hash(`${provider}|${voice}|${style}|${pronounce}|${lang}${text}`)
}
