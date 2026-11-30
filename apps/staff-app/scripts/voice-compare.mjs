// The voice A/B comparison (docs/VOICE_EVALUATION.md): the same sentences, word for word, said by
// each variant: the speaking instructions before 26 November 2026 (v5) and now (v6), each in the
// voices marin and cedar. Everything is saved for listening, under blind labels, with a scorecard to
// fill in and the time each line took to start.
//
//   npm run voice:compare -- --list                 only lists the sentences and variants: no calls
//   npm run voice:compare                           all of them (17 sentences × 4 variants = 68 lines)
//   npm run voice:compare -- --voices marin         one voice (old vs new instructions only)
//   npm run voice:compare -- --only en              English only (or pcm)
//   npm run voice:compare -- --speech               the older speech model (gpt-4o-mini-tts) instead
//                                                   of the realtime one the app uses
//
// THIS SPENDS OPENAI CREDIT (68 short lines for the whole set). It calls OpenAI directly with the key
// in OPENAI_API_KEY, from your own shell; it never reads a file for it. Easiest, from apps/staff-app:
//     node --env-file=.env.local scripts/voice-compare.mjs
// Run it yourself; it is never run by tests or checks. Nothing about any customer is sent: the
// sentences are Assisa's fixed lines, and the few with an amount or a date have made-up ones.
//
// Out: voice-eval/<date-time>/ (git ignores voice-eval/):
//   audio/S01-A.wav …   each sentence by each variant, under a letter chosen at random per sentence
//   scorecard.csv       one row per recording: score each criterion 1 to 5 while listening
//   key.csv             which letter was which variant: open it only after scoring

import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
import { previousInstructions } from './voice-eval/previous-instructions.mjs'

const APP = join(dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const flag = (name) => args.includes(`--${name}`)
const option = (name) => {
  const at = args.indexOf(`--${name}`)
  return at >= 0 ? args[at + 1] : undefined
}
const listOnly = flag('list')
const useSpeech = flag('speech')
const voices = (option('voices') ?? 'marin,cedar').split(',').filter(Boolean)
const only = option('only')

const vite = await createServer({ root: APP, configFile: false, appType: 'custom', logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true, include: [] } })
const load = (path) => vite.ssrLoadModule(path)
const { EVAL_SENTENCES, CRITERIA } = await load('/src/features/voice/evaluation.ts')
const { openaiInstructions, styleFor } = await load('/src/features/voice/instructions.ts')
const { speakable } = await load('/src/features/voice/speakable.ts')
const { isApprovedLine } = await load('/src/features/privacy/approvedLines.ts')
const { speakRealtime, OPENAI_REALTIME_MODEL } = await load('/server/realtimeSpeech.ts')
const { OPENAI_TTS_MODEL } = await load('/server/voiceProfile.ts')
await vite.close()

const INSTRUCTIONS = { previous: previousInstructions, current: openaiInstructions }
const variants = Object.keys(INSTRUCTIONS).flatMap((instructions) => voices.map((voice) => ({ instructions, voice })))
const sentences = EVAL_SENTENCES.filter((s) => !only || s.language === only)
const model = useSpeech ? OPENAI_TTS_MODEL : OPENAI_REALTIME_MODEL

console.log(`Voice comparison: ${sentences.length} sentences × ${variants.length} variants = ${sentences.length * variants.length} lines, with ${model}.`)
console.log(`Variants: ${variants.map((v) => `${v.instructions} instructions / ${v.voice}`).join('; ')}\n`)
for (const s of sentences) {
  const said = speakable(s.text)
  const approved = isApprovedLine(said)
  console.log(`  ${s.id.padEnd(22)} ${approved ? 'approved ' : 'synthetic'}  ${said}`)
}
if (listOnly) process.exit(0)

const key = process.env.OPENAI_API_KEY
if (!key) {
  console.error('\nOPENAI_API_KEY is not set in this shell. From apps/staff-app: node --env-file=.env.local scripts/voice-compare.mjs')
  process.exit(1)
}

const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')
const OUT = join(APP, 'voice-eval', stamp)
mkdirSync(join(OUT, 'audio'), { recursive: true })

/** 16-bit, 24 kHz, mono PCM as a WAV file. */
function wav(pcm) {
  const header = Buffer.alloc(44)
  header.write('RIFF', 0)
  header.writeUInt32LE(36 + pcm.length, 4)
  header.write('WAVEfmt ', 8)
  header.writeUInt32LE(16, 16)
  header.writeUInt16LE(1, 20)
  header.writeUInt16LE(1, 22)
  header.writeUInt32LE(24000, 24)
  header.writeUInt32LE(48000, 28)
  header.writeUInt16LE(2, 32)
  header.writeUInt16LE(16, 34)
  header.write('data', 36)
  header.writeUInt32LE(pcm.length, 40)
  return Buffer.concat([header, pcm])
}

/** One line in one variant: its sound, and how long it took to start and to finish. */
async function say(text, voice, instructions) {
  const t0 = performance.now()
  let first = 0
  const parts = []
  if (useSpeech) {
    const res = await fetch('https://api.openai.com/v1/audio/speech', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, input: text, voice, instructions, response_format: 'pcm' }),
    })
    if (!res.ok || !res.body) throw new Error(`OpenAI answered ${res.status}`)
    const reader = res.body.getReader()
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      first ||= performance.now()
      parts.push(Buffer.from(value))
    }
  } else {
    await speakRealtime({ key, text, voice, instructions, firstAudioMs: 20_000 }, (pcm) => {
      first ||= performance.now()
      parts.push(pcm)
    })
  }
  return { pcm: Buffer.concat(parts), startMs: Math.round(first - t0), totalMs: Math.round(performance.now() - t0) }
}

const cell = (s) => (/[",\n]/.test(String(s)) ? `"${String(s).replace(/"/g, '""')}"` : String(s))
const LETTERS = 'ABCDEFGH'
const score = [['label', 'sentence', 'scenario', 'language', 'text', ...CRITERIA, 'start (ms)', 'whole line (ms)', 'Bank Privacy Mode: may her voice say it?', 'notes']]
const keyRows = [['label', 'sentence', 'instructions', 'voice']]
let failed = 0

for (const [n, s] of sentences.entries()) {
  const said = speakable(s.text)
  // Each sentence's variants get letters in a random order, so the scores aren't swayed by knowing which is which.
  const order = [...variants].sort(() => Math.random() - 0.5)
  for (const [i, v] of order.entries()) {
    const label = `S${String(n + 1).padStart(2, '0')}-${LETTERS[i]}`
    const instructions = INSTRUCTIONS[v.instructions](styleFor(s.text), '', s.language)
    try {
      const r = await say(said, v.voice, instructions)
      writeFileSync(join(OUT, 'audio', `${label}.wav`), wav(r.pcm))
      score.push([label, s.id, s.scenario, s.language, said, ...CRITERIA.map(() => ''), r.startMs, r.totalMs, isApprovedLine(said) ? 'yes' : 'no: made-up details (the tablet says these)', ''])
      console.log(`  ${label}  ${(r.pcm.length / 48000).toFixed(1)} s, started in ${r.startMs} ms`)
    } catch (e) {
      failed++
      console.error(`  ${label}  not made: ${e instanceof Error ? e.message : e}`)
    }
    keyRows.push([label, s.id, v.instructions === 'previous' ? 'v5 (before 26 Nov 2026)' : 'v6 (now)', v.voice])
  }
}

writeFileSync(join(OUT, 'scorecard.csv'), score.map((r) => r.map(cell).join(',')).join('\n') + '\n')
writeFileSync(join(OUT, 'key.csv'), keyRows.map((r) => r.map(cell).join(',')).join('\n') + '\n')
console.log(`\nSaved in ${OUT}. Listen to audio/ and fill in scorecard.csv; then open key.csv (docs/VOICE_EVALUATION.md).`)
if (failed) process.exit(1)
