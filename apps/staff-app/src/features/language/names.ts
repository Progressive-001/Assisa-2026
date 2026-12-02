// Reading a person's name from what they said or typed, the way a careful person at a counter would:
// - a spelled name counts more than a heard one ("Nwaeze, N-W-A-E-Z-E": the spelling wins);
// - spelling is read however people say it: "N-W-A-E-Z-E", "N, W, A, E, Z, E", "N. W. A…",
//   "N double U A…", "N for Nigeria, W for water…";
// - "my surname is …" and "my first name is …" change only that part;
// - a part that was misheard is replaced on its own ("Waeze David" + "N-W-A-E-Z-E" → "Nwaeze David").
//
// No list decides whether a name is allowed: any name can be said, spelled or typed. The list of
// common Nigerian names below only helps listening hear them, and puts back a sound listening often
// drops (the "N" that starts many Igbo names: "Waeze" → "Nwaeze"). Assisa always says the name back
// before it counts, so a wrong guess is caught and put right.

import { ENGLISH_NAMES } from './nigerian'

/** Common Nigerian names and surnames (Yoruba, Igbo, Hausa and others). */
const YORUBA =
  'Abimbola Abiodun Adebayo Adebisi Adebola Adebowale Adedayo Adedeji Adegbite Adegoke Adekunle Adeleke Adeleye Ademola Ademuyiwa Adenike Adeola Adeolu Adeoye Aderonke Adesina Adesola Adetola Adetokunbo Adewale Adewumi Adeyemi Adeyinka Adio Afolabi Aina Ajayi Ajibola Akanbi Akande Akinde Akinola Akintola Akinwale Akinwumi Akinyemi Alabi Alake Amoke Anjola Awolowo Ayinde Ayobami Ayodeji Ayodele Ayokunle Ayomide Ayotunde Babajide Babalola Babatunde Bamidele Bankole Bimbo Bisi Bolaji Bolanle Bose Bukola Damilola Dayo Demilade Dotun Dupe Ebunoluwa Eniola Fashola Fawehinmi Fayemi Femi Folake Folarin Folasade Folashade Funke Funmilayo Funmilola Gbemisola Gbenga Ibukun Idowu Ifeoluwa Ige Ikeoluwa Iyabo Jumoke Kayode Kehinde Kemi Kolawole Kunle Labake Lanre Modupe Mojisola Moradeke Morenike Moyosore Niyi Nike Obafemi Obasanjo Odunayo Ogunbanjo Ogunbiyi Ogunde Ogundeyi Ogunlana Ogunleye Ogunsanya Ojo Oke Okunola Oladele Oladipo Olaide Olajide Olakunle Olamide Olamiposi Olaniyan Olanrewaju Olaoluwa Olatunde Olatunji Olawale Olayemi Olayinka Olufemi Olufunke Olugbenga Olumide Olusegun Oluwadamilare Oluwafemi Oluwafunmilayo Oluwakemi Oluwaseun Oluwaseyi Oluwatobi Oluwatoyin Oluwatosin Oluwatomisin Oluwatimilehin Oluwapelumi Oluwabukola Oluwadamilola Oluwakayode Oluwole Omolara Omotola Omowunmi Opeyemi Oreoluwa Oyebanji Oyedele Oyekan Oyelaran Oyeleke Oyerinde Oyewole Oyinkansola Oyindamola Ronke Rotimi Sade Segun Seun Seyi Shola Simisola Sola Soyinka Taiwo Temidayo Temitope Titilayo Tobi Toke Tolani Tolulope Tomiwa Tope Tosin Toyin Tunde Tunji Wale Wuraola Yejide Yemi Yetunde Yewande Yinka'
const IGBO =
  'Achebe Ada Adaeze Adaku Adanna Adaobi Agu Akachi Amaka Amarachi Anayo Anozie Anyanwu Azikiwe Azubuike Chiamaka Chibueze Chibuike Chidera Chidi Chidiebere Chidinma Chidozie Chiemeka Chigozie Chijioke Chika Chikamso Chikodi Chima Chimamanda Chimezie Chinasa Chinedu Chinelo Chinonso Chinwe Chinyere Chioma Chisom Chizoba Chukwu Chukwudi Chukwuebuka Chukwuemeka Chukwuma Ebere Ebuka Echezona Eke Ekene Emeka Eze Ezeani Ezeh Ezekwesili Ezenwa Ezinne Ibe Ifeanyi Ifeoma Igwe Iheanacho Ihejirika Ijeoma Ikechukwu Ikenna Iroegbu Iwuchukwu Kelechi Kenechukwu Kosisochukwu Mbah Mmesoma Nkechi Nkem Nkiru Nnadi Nnaemeka Nnamdi Nneka Nnenna Ngozi Nwabudike Nwabueze Nwachukwu Nwadike Nwaeze Nwafor Nwagbara Nwaigwe Nwakaego Nwakanma Nwankwo Nwanna Nwaogu Nweke Nwogu Nwoke Nwokedi Nwoko Nwokocha Nwokolo Nwosu Nwoye Nzeribe Obi Obiageli Obiakor Obinna Obiora Odinaka Odogwu Ogbonna Ogbu Ojukwu Okafor Okechukwu Okeke Okonkwo Okorie Okoro Okoye Okpara Oluchi Onuoha Onwuka Onyeka Onyekachi Onyema Onyinye Somto Somtochukwu Tochukwu Uche Uchenna Udeh Ugochukwu Ugonna Ugwu Ujunwa Uzochukwu Uzoma'
const HAUSA =
  'Abdullahi Abubakar Adamu Ahmed Aisha Aliyu Amina Aminu Asabe Bala Balarabe Bashir Bello Dahiru Danjuma Danladi Dauda Fatima Gambo Garba Hadiza Halima Haruna Hassan Hauwa Ibrahim Idris Isa Jamilu Jibril Kabir Kabiru Khadija Ladi Lawal Mahmud Maikano Maryam Muhammad Musa Mustapha Nafisa Nasiru Nuhu Rabiu Sadiq Sadiya Salisu Sani Shehu Suleiman Talatu Tanko Umar Usman Yahaya Yakubu Yusuf Zainab Zubairu'
const OTHERS = // Efik, Ibibio, Edo, Urhobo, Isoko, Ijaw, Tiv, Idoma, Itsekiri
  'Agbo Akpan Aniekan Aondona Bassey Ebi Ebiere Edet Efe Effiong Eghosa Ehigie Ehis Ejiro Ekaette Ekong Ekpo Ese Essien Etim Igbinedion Imaobong Inyang Iorliam Iyobosa Msughter Mukoro Nsikak Oche Ochigbo Ogbole Oghenekaro Oghenetega Okon Omagbemi Omoregie Onome Osagie Osaro Osas Osaze Ovie Preye Tamuno Tega Tersoo Terver Timipre Tonye Tsola Udo Uduaghan Ufot Utibe Uyi'

export const NIGERIAN_NAMES: readonly string[] = [YORUBA, IGBO, HAUSA, OTHERS].flatMap((s) => s.split(' '))
const KNOWN = new Map(NIGERIAN_NAMES.map((n) => [n.toLowerCase(), n]))

/** Titles people give with their name ("Mrs Okafor", "Chief Adebayo", "Alhaji Musa"). Prince,
 *  Princess, Eze and Igwe are left out: in Nigeria they are often the name itself. */
export const TITLES =
  /^(mr|mrs|miss|ms|dr|chief|alhaji|alhaja|hajia|hajiya|pastor|prof|engr|barr|madam|sir|mallam|evangelist|deacon|deaconess|rev|bishop|imam|elder|oba|emir)\.?$/i

/**
 * The title said with a name, kept apart from it: "Chief Nwaeze" → Nwaeze, with "Chief" to address
 * the customer by. The form gets the name only. A title on its own is left as it is.
 */
export function splitTitle(name: string): { name: string; title?: string } {
  const parts = name.trim().split(/\s+/)
  const titles: string[] = []
  while (parts.length > 1 && TITLES.test(parts[0])) titles.push(tidy(parts.shift()!.replace(/\.$/, '')))
  return titles.length ? { name: parts.join(' '), title: titles.join(' ') } : { name: name.trim() }
}

/** Hausa letters said as their plain letter when spelling ("Ɗanjuma" → D, A, N…). */
const HOOKED: Record<string, string> = { ɓ: 'b', ɗ: 'd', ƙ: 'k', ƴ: 'y' }

/**
 * The letters of the name, for saying back: "Nwaeze David" → "N, W, A, E, Z, E". Someone who can't
 * read the screen can then check the spelling by ear. Common English names ("David") and titles
 * are left out: nobody needs them spelled. Tone marks are dropped ("Ìkẹyìn" → I, K, E, Y, I, N).
 * Empty when there is nothing to spell.
 */
export function spellOut(name: string): string {
  return name
    .split(/\s+/)
    .map((part) => part.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[ɓɗƙƴ]/g, (c) => HOOKED[c]))
    .filter((part) => part && !TITLES.test(part) && !ENGLISH_NAMES.has(part))
    .map((part) => [...part.toUpperCase().replace(/[^A-Z]/g, '')].join(', '))
    .filter(Boolean)
    .join(', then ')
}

// ── Spelling ──

/** Letters said as words, which only count next to other spelled letters. Words that are also
 *  ordinary English ("you", "see", "are", "why", "oh") are left out on purpose. */
const LETTER_WORDS: Record<string, string> = {
  bee: 'B', cee: 'C', dee: 'D', ef: 'F', eff: 'F', gee: 'G', aitch: 'H', haitch: 'H', jay: 'J', kay: 'K', el: 'L', ell: 'L', em: 'M', en: 'N',
  pee: 'P', cue: 'Q', ar: 'R', ess: 'S', tee: 'T', vee: 'V', ex: 'X', wye: 'Y', zed: 'Z', zee: 'Z',
}
/** "space", "then", "next word": the customer moving on to the next part of the name. */
const WORD_BREAK = /^(space|then|next|new)$/i

type Tok = { kind: 'letter'; ch: string; start: number; end: number } | { kind: 'sep'; sep: ' ' | ',' | '.' | '-' | '|'; start: number; end: number }

/** Spelled-out names as words: "N-W-A-E-Z-E D-A-V-I-D", "N, W, A, E, Z, E. D, A, V, I, D." and
 *  "N double U A E Z E" all become "Nwaeze David" (and "Nwaeze" when only one is spelled).
 *  Returns the text with the spellings replaced, and the words that were spelled. */
export function unspell(text: string): { text: string; spelled: string[] } {
  // "That’s" is one word, not "That" and the letter s.
  const words = [...text.matchAll(/[\p{L}\p{M}]+(?:['’][\p{L}\p{M}]+)*/gu)]
  const toks: Tok[] = []
  for (let i = 0; i < words.length; i++) {
    const w = words[i]
    const start = w.index
    const word = w[0]
    const next = words[i + 1]
    const between = (a: RegExpExecArray | RegExpMatchArray, b: RegExpExecArray | RegExpMatchArray | undefined) => (b ? text.slice((a.index ?? 0) + a[0].length, b.index) : '')
    // "double u" / "double you" → W
    if (/^double$/i.test(word) && next && /^(u|you|yu)$/i.test(next[0]) && /^[\s-]*$/.test(between(w, next))) {
      toks.push({ kind: 'letter', ch: 'W', start, end: (next.index ?? 0) + next[0].length })
      i++
      continue
    }
    // "N for Nigeria", "W as in water", "E like egg" → the letter
    if (word.length === 1 && next) {
      const tail = text.slice(start + 1)
      const m = tail.match(/^\s*(?:for|as in|like)\s+[\p{L}\p{M}]+/iu)
      if (m) {
        toks.push({ kind: 'letter', ch: word.toUpperCase(), start, end: start + 1 + m[0].length })
        while (i + 1 < words.length && (words[i + 1].index ?? 0) < start + 1 + m[0].length) i++
        continue
      }
    }
    if (word.length === 1) toks.push({ kind: 'letter', ch: word.toUpperCase(), start, end: start + 1 })
    else if (LETTER_WORDS[word.toLowerCase()]) toks.push({ kind: 'letter', ch: LETTER_WORDS[word.toLowerCase()], start, end: start + word.length })
    else if (WORD_BREAK.test(word)) toks.push({ kind: 'sep', sep: '|', start, end: start + word.length })
    else toks.push({ kind: 'sep', sep: '|', start: -1, end: -1 }) // an ordinary word ends any spelling
  }

  // Runs of letters with only separators (spaces, commas, dots, dashes) between them.
  const out: { start: number; end: number; words: string[] }[] = []
  let i = 0
  while (i < toks.length) {
    if (toks[i].kind !== 'letter') {
      i++
      continue
    }
    const letters: string[] = []
    const seps: (' ' | ',' | '.' | '-' | '|')[] = []
    const startAt = toks[i].start
    let endAt = toks[i].end
    let j = i
    for (;;) {
      const tok = toks[j] as Extract<Tok, { kind: 'letter' }>
      letters.push(tok.ch)
      endAt = tok.end
      // What lies between this letter and the next one?
      let k = j + 1
      let breakWord = false
      while (k < toks.length && toks[k].kind === 'sep' && toks[k].start >= 0) {
        breakWord = true // "space", "then"
        k++
      }
      const nextTok = toks[k]
      if (!nextTok || nextTok.kind !== 'letter') break
      const gap = text.slice(endAt, nextTok.start).replace(/\b(space|then|next|new)\b/gi, '')
      if (!/^[\s,.\-–—:;/]*$/.test(gap)) break
      seps.push(breakWord ? '|' : /[-–—]/.test(gap) ? '-' : /,/.test(gap) ? ',' : /\./.test(gap) ? '.' : ' ')
      j = k
    }
    const dashed = seps.length > 0 && seps.every((s) => s === '-')
    if (letters.length >= 3 || (letters.length === 2 && dashed)) {
      // The separator used most is the one between letters; any other one starts a new word.
      const count = new Map<string, number>()
      for (const s of seps) if (s !== '|') count.set(s, (count.get(s) ?? 0) + 1)
      const inner = [...count].sort((a, b) => b[1] - a[1])[0]?.[0]
      const parts: string[] = [letters[0]]
      for (let n = 0; n < seps.length; n++) {
        if (seps[n] === inner) parts[parts.length - 1] += letters[n + 1]
        else parts.push(letters[n + 1])
      }
      out.push({ start: startAt, end: endAt, words: parts.filter((p) => p.length >= 2).map(capital) })
    }
    i = j + 1
  }
  if (!out.length) return { text, spelled: [] }
  let result = ''
  let at = 0
  for (const r of out) {
    result += text.slice(at, r.start) + r.words.join(' ')
    at = r.end
  }
  result += text.slice(at)
  return { text: result.replace(/(\p{L})\.(?=\s|$)/gu, '$1').trim(), spelled: out.flatMap((r) => r.words) }
}

const capital = (w: string) => w[0].toUpperCase() + w.slice(1).toLowerCase()

// ── Reading a name ──

export type SaidName = {
  /** The name's words in order, when the customer said the whole name. */
  words: string[]
  /** Parts named outright: "my surname is …", "my first name is …". */
  first?: string
  middle?: string
  surname?: string
  /** Words the customer spelled, letter by letter. */
  spelled: string[]
}

/** Nigerian Pidgin ways in to a name: "my name na Musa Bello", "na Musa", "I be Musa", "na me be Musa". */
const PIDGIN_LEAD = /^\s*(?:(?:my\s+)?name\s+(?:na|be)|na\s+me\s+be|i\s+be|na)\s+/i
const LEAD =
  /^.*?\b(my name is|my name's|name is|my full name is|name should be|should be|change (?:it|my name) to|is actually|it'?s spelt|it'?s spelled|it is spelt|it is spelled|spelt|spelled|spelling is|i spell it|i am|i'm|i’m|it's|it’s|it is|that's|that’s|that is|this is|call me)\s+/i
const PART = String.raw`([\p{L}\p{M}'’-]+(?:\s+[\p{L}\p{M}'’-]+)?)`
const LABELS: [keyof Pick<SaidName, 'first' | 'middle' | 'surname'>, RegExp][] = [
  ['surname', new RegExp(String.raw`\b(?:surname|last name|family name)\s*(?:is|:|na|be)?\s+${PART}`, 'iu')],
  ['first', new RegExp(String.raw`\b(?:first name|given name|christian name|forename)\s*(?:is|:|na|be)?\s+${PART}`, 'iu')],
  ['middle', new RegExp(String.raw`\b(?:middle name|other name)\s*(?:is|:|na|be)?\s+${PART}`, 'iu')],
]
/** Words that end a named part: "my surname is Nwaeze and my first name is David". */
const PART_END = /^(and|my|the|but|then|while|plus|also|is|na)$/i
/** Words that are never part of a name. */
const FILLER = /^(and|or|my|the|is|its|it's|name|names|surname|please|sir|ma|madam|okay|ok|so|yes|no|correct|that|thats|spelt|spelled|spelling|letters?)$/i

/**
 * A name's capitals: one at the start of each part, however it was written. A name said aloud reaches
 * Assisa in any case at all — "ADAEZE OKAFOR" from a shout across the hall, "adAEze" from a keyboard —
 * and the form, the read-back and her own voice all want the name as it would be written on a card.
 * An apostrophe or a hyphen starts a new part (O'Brien, N'Duka, Adebayo-Esho), accents are kept
 * (Ọláyínká, Àjàyí), and a name already written properly comes back exactly as it went in.
 */
const tidy = (w: string) => {
  // A name written its own way, in the one way a name is written (McDonald, MacAulay, deVere,
  // O'Brien): their spelling, kept as it is. A name said aloud arrives in any case at all — "ADAEZE
  // OKAFOR" from a shout across the hall, "adAEze" from a keyboard — and there is no name written
  // that way, so capitals that fell on a name are put right rather than kept.
  const inner = [...w].flatMap((ch, i) => (i > 0 && /\p{Lu}/u.test(ch) ? [i] : []))
  if (inner.length === 1 && /\p{Ll}/u.test(w[inner[0] + 1] ?? '')) return w
  return w
    .toLowerCase()
    .replace(/(^|[-'’ʼ])(\p{L})/gu, (_, sep: string, ch: string) => sep + ch.toUpperCase())
}

/** What name, or which parts of it, the customer gave. Undefined when there is no name in it. */
export function readName(raw: string): SaidName | undefined {
  const { text, spelled } = unspell(raw.normalize('NFC'))
  const labelled: Partial<SaidName> = {}
  for (const [part, re] of LABELS) {
    const m = text.match(re)
    if (!m) continue
    const words = m[1].split(/\s+/)
    const cut = words.findIndex((w) => PART_END.test(w))
    const kept = (cut < 0 ? words : words.slice(0, cut)).filter((w) => !FILLER.test(w)).map(tidy)
    if (kept.length) labelled[part] = kept.join(' ')
  }
  if (labelled.first || labelled.middle || labelled.surname) return { words: [], ...labelled, spelled }

  const rest = text
    .replace(PIDGIN_LEAD, '')
    .replace(LEAD, '')
    .replace(LEAD, '') // "my name is … that's …"
    .replace(/[.!?]+$/g, '')
    .replace(/\s*,\s*/g, ' ') // "Ogundeyi, Kehinde": surname first, then the first name
    .trim()
  if (!/^\p{L}[\p{L}\p{M} .'’-]{1,80}$/u.test(rest)) return undefined
  let words = rest.split(/[\s.]+/).filter((w) => w && !FILLER.test(w)).map(tidy)
  // Said, then spelled: the spelling wins ("Waeze, N-W-A-E-Z-E" → "Nwaeze").
  if (spelled.length) {
    const isSpelled = (w: string) => spelled.some((s) => s.toLowerCase() === w.toLowerCase())
    const seen = new Set<string>()
    words = words.filter((w) => {
      const key = w.toLowerCase()
      if (isSpelled(w)) {
        if (seen.has(key)) return false
        seen.add(key)
        return true
      }
      return !spelled.some((s) => close(s, w))
    })
  } else {
    // Said twice ("Nwaeze Nwaeze"): once.
    words = words.filter((w, n) => n === 0 || w.toLowerCase() !== words[n - 1].toLowerCase())
  }
  if (!words.length || words.length > 5) return undefined
  return { words, spelled }
}

/** The whole name from what was said, without anything known before. */
export function nameOf(said: SaidName): string | undefined {
  if (said.words.length) return said.words.join(' ')
  const parts = [said.first, said.middle, said.surname].filter(Boolean)
  return parts.length ? parts.join(' ') : undefined
}

/** The name after this answer: a whole new name, or the earlier name with one part put right. */
export function mergeName(current: string | undefined, said: SaidName): string | undefined {
  const now = current?.trim() ? current.trim().split(/\s+/) : []
  if (said.first || said.middle || said.surname) {
    if (!now.length) return nameOf(said)
    const out = [...now]
    // Names are said surname first or last, so which part is which isn't known: the part it sounds
    // like is the one being put right; failing that, not the part that is a common first name
    // ("Wise David" + "my surname is Nwaeze" → "Nwaeze David").
    const place = (word: string, wantGiven: boolean, fallback: number) => {
      const near = closestPart(out, word, 0.6)
      if (near >= 0) return near
      if (out.length === 2) {
        const given = out.map(isGiven)
        if (given[0] !== given[1]) return given.indexOf(wantGiven)
      }
      return fallback
    }
    if (said.first) out[place(said.first, true, 0)] = said.first
    if (said.surname) {
      if (out.length >= 2) out[place(said.surname, false, out.length - 1)] = said.surname
      else out.push(said.surname)
    }
    if (said.middle) {
      if (out.length >= 3) out[1] = said.middle
      else out.splice(Math.max(1, out.length - 1), 0, said.middle)
    }
    return out.join(' ')
  }
  const words = said.words
  if (!words.length) return undefined
  // A part they already have, said again ("my name is Okafor" for "Adaeze Okafor"): the name is
  // what it was. Nothing is replaced, and nothing is added twice.
  const have = now.map((w) => w.toLowerCase())
  if (words.every((w) => have.includes(w.toLowerCase()))) return now.join(' ')
  if (now.length > 1 && words.length === 1) {
    // One word that is several parts heard apart ("Ola Miposi" + "O-L-A-M-I-P-O-S-I"): it replaces
    // all of them, not just one.
    const span = spanOf(now, words[0])
    if (span) return [...now.slice(0, span[0]), words[0], ...now.slice(span[1])].join(' ')
    // Otherwise they're putting one part right. Replace the part it sounds closest to (a common
    // first name only when it really sounds like it).
    const at = closestPart(now, words[0], Infinity)
    if (at >= 0) return now.map((w, n) => (n === at ? words[0] : w)).join(' ')
  }
  return words.join(' ')
}

const isGiven = (w: string) => ENGLISH_NAMES.has(w.toLowerCase())

/** Two names, or a name and what was said of it, come to the same words (capitals, dots and commas
 *  aside): "Adaeze Okafor" and "my name is adaeze okafor" are the same name. */
export function sameName(a: string, b: string): boolean {
  const words = (t: string) => t.toLowerCase().replace(/[^\p{L}\s'’-]+/gu, ' ').split(/\s+/).filter(Boolean).join(' ')
  return words(a) === words(b)
}

/** How far apart two spellings are, from 0 (the same) to 1. */
const apart = (a: string, b: string) => distance(a.toLowerCase(), b.toLowerCase()) / Math.max(a.length, b.length)

/** Two or more parts next to each other that one word sounds like, together, closer than it sounds
 *  like any one part: [start, end), or undefined. */
function spanOf(parts: string[], word: string): [number, number] | undefined {
  const single = Math.min(...parts.map((p) => apart(p, word)))
  let best: [number, number] | undefined
  let bestScore = 0.34
  for (let i = 0; i < parts.length; i++) {
    for (let j = i + 2; j <= parts.length; j++) {
      const score = apart(parts.slice(i, j).join(''), word)
      if (score <= bestScore && score < single) {
        bestScore = score
        best = [i, j]
      }
    }
  }
  return best
}

/** Which part of the name a word is putting right: the one it sounds most like (a common first
 *  name counts as further away, unless it is close), or -1 when none is within `limit`. */
function closestPart(parts: string[], word: string, limit: number): number {
  let best = -1
  let bestScore = Infinity
  parts.forEach((p, n) => {
    if (p.toLowerCase() === word.toLowerCase()) return
    let score = distance(p.toLowerCase(), word.toLowerCase()) / Math.max(p.length, word.length)
    if (isGiven(p) && score > 0.34) score += 0.5
    if (score < bestScore) {
      bestScore = score
      best = n
    }
  })
  return bestScore <= limit ? best : -1
}

/** Listening often drops the "N" that starts Igbo names ("Waeze" for "Nwaeze", "Gozi" for
 *  "Ngozi"), or swaps one letter in a long name ("Okonkwor"). Put the known name back; the name
 *  is said back to the customer anyway, so a wrong guess is caught at once. */
export function likelyName(word: string, joined = false): string {
  const key = word.toLowerCase()
  if (KNOWN.has(key) || key.length < 4) return word
  const nasal = KNOWN.get(`n${key}`)
  if (nasal && /^[wgn]/.test(key)) return nasal
  if (key.length >= 7) {
    // A letter dropped or added, or two swapped. One letter changed for another only in a name heard
    // as two words ("Chukwu Emeke"): a word heard whole may be a real name one letter from another
    // ("Oluwatosin", "Oluwatoyin").
    const slip = (n: string) => joined || n.length !== key.length || [...n].sort().join('') === [...key].sort().join('')
    const near = NIGERIAN_NAMES.filter((n) => n.length >= 7 && n.slice(0, 2).toLowerCase() === key.slice(0, 2) && distance(n.toLowerCase(), key) === 1 && slip(n.toLowerCase()))
    if (near.length === 1) return near[0]
  }
  return word
}

/**
 * A whole name as listening heard it, put right where it is known to go wrong: dropped sounds
 * ("Waeze" → "Nwaeze", see `likelyName`), and a known name heard as two words or with a hyphen
 * ("Ade Bayo", "Ola-Oluwa", "Chukwu Emeke" → "Adebayo", "Olaoluwa", "Chukwuemeka"). Only for a
 * heard name: the name is said back with its letters, so a wrong join is caught and put right.
 */
export function likelyFullName(name: string): string {
  const parts = name.split(/\s+/).filter(Boolean)
  const out: string[] = []
  for (let i = 0; i < parts.length; i++) {
    // Two names that are each a name already ("Emeka Eze") stay two names.
    const both = i + 1 < parts.length && KNOWN.has(parts[i].toLowerCase()) && KNOWN.has(parts[i + 1].toLowerCase())
    const joined = i + 1 < parts.length && !both ? knownAsOne(parts[i] + parts[i + 1]) : undefined
    if (joined) {
      out.push(joined)
      i++
    } else {
      out.push((/[-'’]/.test(parts[i]) && knownAsOne(parts[i])) || likelyName(parts[i]))
    }
  }
  return out.join(' ')
}

/** The known name these letters make as one word (one slip allowed in a long one), if any. */
function knownAsOne(text: string): string | undefined {
  const key = text.replace(/[-'’]/g, '').toLowerCase()
  if (key.length < 5) return undefined
  const known = KNOWN.get(key)
  if (known) return known
  const near = likelyName(key, true)
  return near !== key ? KNOWN.get(near.toLowerCase()) : undefined
}

/** Two spellings of the same name, roughly ("Waeze" and "Nwaeze"). */
const close = (a: string, b: string) => {
  const x = a.toLowerCase()
  const y = b.toLowerCase()
  return x !== y && distance(x, y) <= Math.max(1, Math.floor(Math.max(x.length, y.length) / 3))
}

/** Edit distance (insert, delete, change, or swap two letters next to each other). */
export function distance(a: string, b: string): number {
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)])
  for (let j = 1; j <= b.length; j++) d[0][j] = j
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1)
    }
  }
  return d[a.length][b.length]
}
