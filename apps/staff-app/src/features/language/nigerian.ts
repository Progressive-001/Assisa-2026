// How Nigerian names sound, so the voice says them the Nigerian way instead of anglicising them.
//
// The three largest Nigerian languages write their sounds very regularly:
//
// Yorùbá (25 letters): a b d e ẹ f g gb h i j k l m n o ọ p r s ṣ t u w y
//   - no c, q, v, x, z; vowels are pure: a "ah", e "ay/eh", ẹ open "eh", i "ee", o "oh", ọ open "aw", u "oo"
//   - ṣ is "sh"; gb is one sound (g and b together); p is "kp"-like; n after a vowel nasalises it
//   - tonal (high, mid, low, marked with accents), syllables are even: no English-style stress
// Igbo (36 letters): a b ch d e f g gb gh gw h i ị j k kp kw l m n ṅ nw ny o ọ p r s sh t u ụ v w y z
//   - letter pairs (ch, gb, gh, gw, kp, kw, nw, ny, sh) are single sounds; ị ọ ụ are open vowels
//   - a word-initial n or m before a consonant is its own syllable: Ngozi = "n-go-zi"
// Hausa (Boko alphabet): a b ɓ c d ɗ e f g h i j k ƙ l m n o r s sh t ts u w y ʼy z
//   - c is "ch"; ɓ ɗ ƙ are made with a catch in the throat; ts is one sound
// Nigerian Pidgin: English words, said with Nigerian vowels and rhythm (see understand.ts for phrases).
//
// The guide below turns a name into an English-style respelling built from those rules, e.g.
// "Oyerinde" → "oh-yeh-reen-deh", "Chukwuemeka" → "choo-kwoo-eh-meh-kah", "Ngozi" → "n-goh-zee".
// It is a guide for the voice, not a linguistic transcription: tones are not written.

/** Names that are English (often biblical or virtue names) and are already said correctly. */
export const ENGLISH_NAMES = new Set(
  (
    'emmanuel john mary grace blessing peter paul david joseph samuel daniel esther ruth michael victor ' +
    'precious favour favor godwin gift patience joy faith hope mercy charity janet james joshua stephen ' +
    'elizabeth sarah deborah rebecca rachel esther lydia martha naomi anthony richard william henry kevin ' +
    'mr mrs miss ms dr chief alhaji alhaja pastor prof engr barr madam sir hajia mallam rev'
  ).split(' '),
)

const VOWELS: Record<string, string> = {
  a: 'ah', e: 'eh', i: 'ee', o: 'oh', u: 'oo',
  // Yorùbá and Igbo open vowels
  ẹ: 'eh', ọ: 'aw', ị: 'ih', ụ: 'uh',
}

/** Letter pairs that are one sound (Igbo, Yorùbá, Hausa), longest first. */
const DIGRAPHS = ['ch', 'gb', 'gh', 'gw', 'kp', 'kw', 'nw', 'ny', 'sh', 'ts']

const SAY_CONSONANT: Record<string, string> = { ṣ: 'sh', c: 'ch', ɓ: 'b', ɗ: 'd', ƙ: 'k', ṅ: 'ng' }

/** Strip tone marks (á à â ǎ ā, and combining accents) but keep the dot-below letters (ẹ ọ ṣ ị ụ). */
function stripTones(word: string) {
  return word
    .normalize('NFD')
    .replace(/[̀́̂̌̄]/g, '') // grave, acute, circumflex, caron, macron
    .normalize('NFC')
    .toLowerCase()
}

const isVowel = (c: string) => c in VOWELS

/** "oyerinde" → ["o","ye","rin","de"]: (consonant) + vowel (+ a nasal or leftover consonant that ends the syllable). */
function syllables(word: string): string[] {
  const out: string[] = []
  let i = 0
  // Word-initial n/m before a consonant is a syllable of its own (Igbo, also Yorùbá).
  if (/^[nm][^aeiouẹọịụ]/.test(word) && !DIGRAPHS.includes(word.slice(0, 2))) {
    out.push(word[0])
    i = 1
  }
  while (i < word.length) {
    let onset = ''
    while (i < word.length && !isVowel(word[i])) {
      const pair = word.slice(i, i + 2)
      const unit = DIGRAPHS.includes(pair) ? pair : word[i]
      // Double consonants (Hausa "Bello") are said once.
      if (unit !== onset.slice(-unit.length)) onset += unit
      i += unit.length
    }
    if (i >= word.length) {
      // Trailing consonants close the previous syllable ("Okafor" → "for").
      if (out.length) out[out.length - 1] += onset
      else out.push(onset)
      break
    }
    let syl = onset + word[i]
    i++
    // A nasal that is followed by a consonant (or ends the word) closes the syllable: "rin-de".
    if (i < word.length && (word[i] === 'n' || word[i] === 'm') && (i + 1 >= word.length || !isVowel(word[i + 1]))) {
      if (!(i + 1 < word.length && DIGRAPHS.includes(word.slice(i, i + 2)))) {
        syl += word[i]
        i++
      }
    }
    out.push(syl)
  }
  return out
}

/** One syllable in English-style letters: "ye" → "yeh", "rin" → "reen", "kwu" → "kwoo". */
function respellSyllable(s: string): string {
  if (/^[nm]$/.test(s)) return s
  let out = ''
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    // Letter pairs (Igbo "ch", "kw", "nw"…) are one sound: keep them as written.
    if (DIGRAPHS.includes(s.slice(i, i + 2))) {
      out += s.slice(i, i + 2)
      i++
      continue
    }
    if (isVowel(c)) {
      const coda = s.slice(i + 1)
      // Before a closing consonant, "ee"/"oo" read naturally ("reen"); "ah" + n reads as "ahn".
      out += VOWELS[c] + coda.replace(/[ṣcɓɗƙṅ]/g, (x) => SAY_CONSONANT[x] ?? x)
      break
    }
    out += SAY_CONSONANT[c] ?? c
  }
  return out
}

/** "Oyerinde" → "oh-yeh-reen-deh". Returns null for English names, which need no guide. */
export function respellName(name: string): string | null {
  const word = stripTones(name).replace(/[^a-zẹọịụṣɓɗƙṅ]/g, '')
  if (word.length < 2 || ENGLISH_NAMES.has(word)) return null
  const parts = syllables(word).map(respellSyllable).filter(Boolean)
  return parts.length ? parts.join('-') : null
}

/**
 * A pronunciation note for the voice, for the names in a message, e.g.
 * "Say the names the Nigerian way, evenly, with pure vowels and no English stress: Tosin as 'toh-seen'."
 * Empty when the message has no name that needs one.
 */
export function pronunciationGuide(text: string, names: string[]): string {
  const said = new Map<string, string>()
  for (const full of names) {
    for (const part of full.split(/\s+/)) {
      if (part.length < 2 || !new RegExp(`\\b${part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(text)) continue
      const guide = respellName(part)
      if (guide) said.set(part, guide)
    }
  }
  const english = names.flatMap((n) => n.split(/\s+/)).filter((p) => ENGLISH_NAMES.has(stripTones(p)) && new RegExp(`\\b${p}\\b`, 'i').test(text) && !/^(mr|mrs|miss|ms|dr)$/i.test(p))
  const parts: string[] = []
  if (said.size) parts.push(`Say Nigerian names the Nigerian way, evenly, with pure vowels and no English stress: ${[...said].map(([n, g]) => `${n} as "${g}"`).join(', ')}.`)
  if (english.length) parts.push(`Say ${english.join(' and ')} the way Nigerians say it, warmly and clearly.`)
  return parts.join(' ')
}
