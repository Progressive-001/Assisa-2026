// Assisa's own voice for the film: her lines, said once by the running app's voice service and saved
// as WAV files in public/audio.
//
//   node scripts/record-voice.mjs http://localhost:5195
//
// THIS SPENDS VOICE CREDIT, ONCE: one short request per line that isn't recorded yet (five lines).
// Lines already recorded are skipped. Run it only when the script (the lines below) is settled.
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

const PERSON = 'a kind, eloquent customer-service officer in a bank branch'
/** Her lines in the film: file, the words, the language, the feeling. */
const LINES = [
  ['voice-name', 'May I know your name, please?', 'en', 'warm, friendly and natural'],
  ['voice-account', 'Thank you, Kehinde. And your account number?', 'en', 'warm, friendly and natural'],
  ['voice-wetin', 'Wetin happen?', 'pcm', 'warm, attentive and caring'],
  ['voice-confirm', 'No wahala. Make I confirm.', 'pcm', 'attentive, clear and unhurried'],
  ['voice-correct', 'Is this correct?', 'en', 'attentive, clear and unhurried'],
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
for (const [name, text, language, feeling] of LINES) {
  const file = join(OUT, `${name}.wav`)
  if (existsSync(file)) {
    console.log(`  recorded  ${name}`)
    continue
  }
  asked++
  const res = await fetch(`${base}/api/tts`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Assisa-Guest': '1' },
    body: JSON.stringify({ provider: 'openai', text, style: `${feeling}; ${PERSON}`, voice: 'marin', codec: 'pcm', language }),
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
