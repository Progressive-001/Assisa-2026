// The film's voices: the narrator's lines and Assisa's, said once by the running app's voice service
// and saved as WAV files in public/audio.
//
//   node scripts/record-voice.mjs http://localhost:5195
//   node scripts/voice-levels.mjs          (then measure them, so the film times itself to them)
//
// THIS SPENDS VOICE CREDIT, ONCE: one short request per line that isn't recorded yet. Lines already
// recorded are skipped: to record a line again, delete its file first. Run it only when the script
// is settled (the narrator's words are the same as SCRIPT in src/film/clock.ts).
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const base = (process.argv[2] ?? '').replace(/\/$/, '')
if (!/^https?:\/\//.test(base)) {
  console.error('usage: node scripts/record-voice.mjs http://localhost:5195')
  process.exit(2)
}
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'audio')
mkdirSync(OUT, { recursive: true })

const ASSISA = 'a kind, eloquent customer-service officer in a bank branch'
const NARRATOR = 'a warm, grounded Nigerian storyteller, close to the microphone, telling a friend what happened; conversational, never an announcer'
/** The lines: file, the words, the language, the feeling, who is speaking, and the voice. */
const LINES = [
  // Assisa, in her own voice.
  ['voice-wetin', 'Wetin happen?', 'pcm', 'warm, attentive and caring', ASSISA, 'marin'],
  ['voice-correct', 'Is this correct?', 'en', 'attentive, clear and unhurried', ASSISA, 'marin'],
  // The narrator: one customer's Monday morning, told twice.
  ['voice-n1', 'Monday, nine-twelve. Kehinde sent money that never arrived.', 'en', 'calm, setting the scene', NARRATOR, 'cedar'],
  ['voice-n2', 'At the bank, twenty-three people are ahead of her.', 'en', 'matter-of-fact, a little weary', NARRATOR, 'cedar'],
  ['voice-n3', 'The form? She’s not sure which box is which. And she has no pen.', 'en', 'wry and sympathetic', NARRATOR, 'cedar'],
  ['voice-n4', 'Ten-forty. Still waiting.', 'en', 'flat and tired, slow', NARRATOR, 'cedar'],
  ['voice-n5', 'What if she could just say it?', 'en', 'quiet and curious, leaning in', NARRATOR, 'cedar'],
  ['voice-n6', 'Same Monday. This time, she tells Assisa.', 'en', 'lighter, a fresh start', NARRATOR, 'cedar'],
  ['voice-n7', 'In her own words. The form fills itself.', 'en', 'warm and pleased', NARRATOR, 'cedar'],
  ['voice-n8', 'By nine-fifteen, it’s with customer care: complete, and ready to review.', 'en', 'clear and reassuring', NARRATOR, 'cedar'],
  ['voice-n9', 'She takes her ticket, and goes on with her day.', 'en', 'relieved and easy', NARRATOR, 'cedar'],
  ['voice-n10', 'When the bank has looked into it, they reach her.', 'en', 'calm and sure', NARRATOR, 'cedar'],
  ['voice-n11', 'Assisa. Say it. Don’t write it.', 'en', 'warm and confident, each phrase its own beat', NARRATOR, 'cedar'],
]

/** Raw 24 kHz mono 16-bit sound → a WAV file. */
function wav(pcm) {
  const h = Buffer.alloc(44)
  h.write('RIFF', 0)
  h.writeUInt32LE(36 + pcm.length, 4)
  h.write('WAVE', 8)
  h.write('fmt ', 12)
  h.writeUInt32LE(16, 16)
  h.writeUInt16LE(1, 20)
  h.writeUInt16LE(1, 22)
  h.writeUInt32LE(24000, 24)
  h.writeUInt32LE(48000, 28)
  h.writeUInt16LE(2, 32)
  h.writeUInt16LE(16, 34)
  h.write('data', 36)
  h.writeUInt32LE(pcm.length, 40)
  return Buffer.concat([h, pcm])
}

let asked = 0
for (const [name, text, language, feeling, person, voice] of LINES) {
  const file = join(OUT, `${name}.wav`)
  if (existsSync(file)) {
    console.log(`  recorded  ${name}`)
    continue
  }
  asked++
  const res = await fetch(`${base}/api/tts`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Assisa-Guest': '1' },
    body: JSON.stringify({ provider: 'openai', text, style: `${feeling}; ${person}`, voice, codec: 'pcm', language }),
  })
  const body = Buffer.from(await res.arrayBuffer())
  if (!res.ok || res.headers.get('X-Audio-Codec') !== 'pcm') {
    console.log(`  FAILED    ${name}: ${res.status} ${body.toString('utf8').slice(0, 160)}`)
    continue
  }
  writeFileSync(file, wav(body))
  console.log(`  recorded  ${name}  ${(body.length / 48000).toFixed(1)} s  (${res.headers.get('X-TTS-Model')})  “${text}”`)
}
console.log(`${asked} request(s) made to the voice service.`)
