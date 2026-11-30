// Records the lines that never change (the demo's welcome) in Assisa's usual voice, once, and saves
// them in public/voice so the app plays them from their files and never asks the voice service for
// them again (src/features/voice/tts/shipped.ts).
//
//   npm run voice:record                         records through http://localhost:5174 (npm run dev)
//   npm run voice:record -- http://localhost:5195
//   npm run voice:record -- --list               only lists the lines: nothing is asked for
//   npm run voice:record -- --phrases            also her frequent conversational lines (the
//                                                `natural` pools, the line asking staff to read the
//                                                details out, and other short standing lines: about 60)
//   npm run voice:record -- --all                every fixed line in the phrase list (about 900:
//                                                docs/voice/phrases.csv); only if you want them all
//   npm run voice:record -- --pieces             also her pieces for "Read it to me" (270 short
//                                                clips: digits, number words, days, months, dates,
//                                                letters, a few framing words; English and Pidgin),
//                                                joined on the tablet so a customer's details are
//                                                said without being sent anywhere (features/voice/
//                                                readAloud). Can be given with --phrases.
//
// THIS SPENDS VOICE CREDIT, ONCE: it asks the running server (and so its OpenAI key) to say each line
// that isn't recorded yet: ten short lines the first time. Lines already recorded are skipped, so
// running it again costs nothing. Run it yourself; it is never run by tests or checks.
//
// Run it against the app on your own laptop (npm run dev), where "Try the demo" is open: on a
// deployment with staff accounts the demo is off, and the server refuses it.
//
// A recording plays when the app says that exact line on its own (the welcome, the staff-read line, a
// standing line); a line said together with the next question is one clip, kept on the tablet after
// its first play instead.
//
// Afterwards, commit public/voice. When the voice's direction changes (VOICE_VERSION in
// src/features/voice/tts/clipId.ts, or one language's LANGUAGE_VOICE there), run it again: the
// lines whose ids changed are recorded again and the old recordings are replaced.

import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

const APP = join(dirname(fileURLToPath(import.meta.url)), '..')
const OUT = join(APP, 'public', 'voice')
const args = process.argv.slice(2)
const listOnly = args.includes('--list')
// For checking the tool itself against a practice server (its "voice" is a tone): never commit those.
const practiceOk = args.includes('--practice')
const base = (args.find((a) => /^https?:\/\//.test(a)) ?? 'http://localhost:5174').replace(/\/$/, '')

// The app's own code says which lines, in which voice and delivery, and what each recording is called.
const vite = await createServer({ root: APP, configFile: false, appType: 'custom', logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true, include: [] } })
const load = (path) => vite.ssrLoadModule(path)
const { everyWelcomeLine } = await load('/src/features/kiosk/welcomeSaid.ts')
const { phraseList } = await load('/src/features/voice/phrases.ts')
const { clipId, VOICE_VERSION, voiceVersion } = await load('/src/features/voice/tts/clipId.ts')
const { styleFor } = await load('/src/features/voice/instructions.ts')
const { speakable } = await load('/src/features/voice/speakable.ts')
const { pronunciationGuide } = await load('/src/features/language/nigerian.ts')
const { DEFAULT_VOICE_SETTINGS } = await load('/src/features/voice/settings.ts')
const { decoderFor, encodeFloat } = await load('/src/features/voice/codecs.ts')
const { PIECE_KEYS, pieceClipId, pieceStyle, piecesOf } = await load('/src/features/voice/readAloud/pieces.ts')
await vite.close()

const provider = 'openai'
const voice = DEFAULT_VOICE_SETTINGS.openaiVoice
const phrasesWanted = args.includes('--all') ? 'all' : args.includes('--phrases') ? 'frequent' : 'none'
const phrases = phraseList()
  .filter((p) => !p.piece)
  .map(({ text, language, frequent }) => ({ text, language, frequent }))
const piecesWanted = args.includes('--pieces')
// Her pieces for "Read it to me": each said on its own, level, as a word in the middle of a sentence
// (pieceStyle), named the way the tablet looks for it (pieceClipId). Said exactly as written.
const pieces = ['en', 'pcm'].flatMap((language) =>
  PIECE_KEYS.map((key) => {
    const text = piecesOf(language)[key]
    return { text, said: text, style: pieceStyle(key), pronounce: '', lang: language === 'pcm' ? 'pcm' : '', id: pieceClipId(key, language, voice) }
  }),
)
const asLine = ({ text, language }) => {
  const said = speakable(text)
  const style = styleFor(text)
  const pronounce = pronunciationGuide(text, [])
  const lang = language === 'pcm' ? 'pcm' : ''
  return { text, said, style, pronounce, lang, id: clipId(provider, voice, style, pronounce, lang, said) }
}
// The welcome, always; her phrases when asked for. Every phrase is known, so recordings made with
// --phrases or --all are kept when the command is run again without them.
const welcome = everyWelcomeLine().map(asLine)
const chosen = phrasesWanted === 'none' ? [] : phrases.filter((p) => phrasesWanted === 'all' || p.frequent)
const seen = new Set(welcome.map((l) => l.id))
const lines = [...welcome]
for (const l of [...chosen.map(asLine), ...(piecesWanted ? pieces : [])]) {
  if (seen.has(l.id)) continue
  seen.add(l.id)
  lines.push(l)
}
const known = new Set([...welcome, ...phrases.map(asLine), ...pieces].map((l) => l.id))

// What is recorded already, for this version of the voice.
mkdirSync(OUT, { recursive: true })
const indexPath = join(OUT, 'index.json')
let kept = []
try {
  const index = JSON.parse(readFileSync(indexPath, 'utf8'))
  if (index.version === VOICE_VERSION && Array.isArray(index.ids)) kept = index.ids.filter((id) => existsSync(join(OUT, `${id}.pcm`)) && existsSync(join(OUT, `${id}.adpcm`)))
} catch {
  // No list yet.
}
const have = new Set(kept)
const todo = lines.filter((l) => !have.has(l.id))

console.log(`Assisa's ${phrasesWanted === 'none' ? 'welcome' : phrasesWanted === 'all' ? 'welcome and every fixed line' : 'welcome and frequent lines'}${piecesWanted ? ', and her pieces for "Read it to me"' : ''}: ${lines.length} lines, voice "${voice}", ${VOICE_VERSION}.`)
for (const l of lines) console.log(`  ${have.has(l.id) ? 'recorded' : 'to record'}  ${l.lang || 'en'}  ${l.said}`)
if (listOnly) process.exit(0)
if (!todo.length) {
  console.log('\nAll of them are recorded already: nothing was asked of the voice service.')
  process.exit(0)
}
console.log(`\nAsking ${base} to say ${todo.length} line${todo.length === 1 ? '' : 's'} (this uses that server's voice credit, once)…`)

let made = 0
for (const l of todo) {
  const fields = { provider, text: l.said, style: l.style, voice, codec: 'pcm', ...(l.lang ? { language: l.lang } : {}) }
  // The same request the app would make: by its address for a line with nothing to pronounce.
  const guest = { 'X-Assisa-Guest': '1' }
  let res
  try {
    res = l.pronounce
      ? await fetch(`${base}/api/tts`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...guest }, body: JSON.stringify({ ...fields, pronounce: l.pronounce }) })
      : await fetch(`${base}/api/tts?${new URLSearchParams({ ...fields, v: voiceVersion(l.lang) })}`, { headers: guest })
  } catch (e) {
    console.error(`\nCouldn't reach ${base}: is the app running there? (${e instanceof Error ? e.message : e})`)
    process.exit(1)
  }
  if (!res.ok) {
    console.error(`  not recorded (the server answered ${res.status}): ${l.said}`)
    continue
  }
  const model = res.headers.get('X-TTS-Model') ?? ''
  if (model === 'practice-mode' && !practiceOk) {
    console.error(`\n${base} is in practice mode (no voice service): its sound is only a tone, so nothing was saved.\nRun the app with its key (npm run dev) and try again.`)
    process.exit(1)
  }
  const spoke = res.headers.get('X-TTS-Voice') ?? voice
  if (spoke !== voice && model !== 'practice-mode') {
    console.error(`  not recorded (said in "${spoke}", not "${voice}"): ${l.said}`)
    continue
  }
  const pcm = new Uint8Array(await res.arrayBuffer())
  if (pcm.length < 4800) {
    console.error(`  not recorded (almost no sound came back): ${l.said}`)
    continue
  }
  writeFileSync(join(OUT, `${l.id}.pcm`), pcm)
  // The same line, a quarter of the size, for a slow connection: made here, not asked for again.
  writeFileSync(join(OUT, `${l.id}.adpcm`), encodeFloat(decoderFor('pcm').push(pcm), 'adpcm'))
  have.add(l.id)
  made++
  console.log(`  recorded  ${(pcm.length / 48000).toFixed(1)} s  ${l.said}`)
}

// The list the app reads, and no files left from an older voice.
const wanted = [...have].filter((id) => known.has(id))
writeFileSync(indexPath, JSON.stringify({ version: VOICE_VERSION, ids: wanted }, null, 2) + '\n')
for (const file of readdirSync(OUT)) {
  if (/\.(pcm|adpcm)$/.test(file) && !wanted.includes(file.replace(/\.(pcm|adpcm)$/, ''))) rmSync(join(OUT, file))
}
const missing = lines.filter((l) => !have.has(l.id)).length
console.log(`\n${made} recorded now, ${wanted.length} in all. Saved in public/voice: commit that folder.`)
if (missing) process.exit(1)
