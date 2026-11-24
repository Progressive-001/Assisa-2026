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
  ['voice-n11', 'Assisa. You talk. We take it down.', 'en', 'warm and confident, each phrase its own beat', NARRATOR, 'cedar'],
  // The second film, "Not enough hands" (the words are the same as SCRIPT in src/hands/hands.ts).
  ['voice-h1', 'Monday, nine-twelve. Forty people in the hall. Every desk is busy.', 'en', 'calm, setting the scene', NARRATOR, 'cedar'],
  ['voice-h2', 'Mama Kehinde closed her shop to be here.', 'en', 'gentle, with sympathy', NARRATOR, 'cedar'],
  ['voice-h3', 'Baba Bello can’t read the small print.', 'en', 'gentle and respectful', NARRATOR, 'cedar'],
  ['voice-h4', 'Ngozi has thirty minutes.', 'en', 'matter-of-fact, a little pressed', NARRATOR, 'cedar'],
  ['voice-h5', 'And Amaka, behind the glass, has one pair of hands.', 'en', 'warm, on her side', NARRATOR, 'cedar'],
  ['voice-h6', 'Ten-forty. Nobody here is slow. There are just not enough hands.', 'en', 'tired but kind, slow, each sentence its own beat', NARRATOR, 'cedar'],
  ['voice-h7', 'What if they could just say it?', 'en', 'quiet and curious, leaning in', NARRATOR, 'cedar'],
  ['voice-h8', 'Mama Kehinde tells Assisa what happened.', 'en', 'lighter, a fresh start', NARRATOR, 'cedar'],
  ['voice-h9', 'In her own words. The form fills itself.', 'en', 'warm and pleased', NARRATOR, 'cedar'],
  ['voice-h10', 'Then Ngozi says it. Then Baba Bello.', 'en', 'easy, picking up pace', NARRATOR, 'cedar'],
  ['voice-h11', 'Amaka’s team receives each one complete, and ready to review.', 'en', 'clear and reassuring', NARRATOR, 'cedar'],
  ['voice-h12', 'Her hands are free for the answers.', 'en', 'warm, with quiet relief', NARRATOR, 'cedar'],
  ['voice-h13', 'They go on with their day. When the bank has looked into it, it reaches them.', 'en', 'relieved and easy, then calm and sure', NARRATOR, 'cedar'],
  ['voice-h14', 'Assisa. You talk. We take it down.', 'en', 'warm and confident, each phrase its own beat', NARRATOR, 'cedar'],
  // The third film, "Behind the glass" (the words are the same as SCRIPT in src/hands/glass.ts; it also uses voice-h7 and voice-h14).
  ['voice-g1', 'This is Amaka. Customer service, Ikoyi branch.', 'en', 'warm, introducing a colleague he respects', NARRATOR, 'cedar'],
  ['voice-g2', 'Monday, nine-twelve. Forty people. Every desk is busy.', 'en', 'calm, setting the scene', NARRATOR, 'cedar'],
  ['voice-g3', 'Every complaint starts with a form. And most forms start with a question.', 'en', 'matter-of-fact, a little wry', NARRATOR, 'cedar'],
  ['voice-g4', 'A name she can’t read. An account number, one digit short.', 'en', 'patient, sympathetic', NARRATOR, 'cedar'],
  ['voice-g5', 'Ten-forty. She is not slow. She is one person.', 'en', 'tired but firm, on her side; each sentence its own beat', NARRATOR, 'cedar'],
  ['voice-g6', 'Now Assisa listens first.', 'en', 'lighter, a fresh start', NARRATOR, 'cedar'],
  ['voice-g7', 'Each customer says it in their own words, and confirms it.', 'en', 'warm and clear', NARRATOR, 'cedar'],
  ['voice-g8', 'What reaches Amaka is complete. Typed. Confirmed. Ready to review.', 'en', 'clear and reassuring; a beat after each of the short sentences', NARRATOR, 'cedar'],
  ['voice-g9', 'Her morning goes to answers, not to forms.', 'en', 'warm, with quiet relief', NARRATOR, 'cedar'],
  ['voice-g10', 'And when she has looked into it, she reaches them.', 'en', 'calm and sure', NARRATOR, 'cedar'],
  // The fourth film, "In the branch too" (the words are the same as SCRIPT in src/hands/branch.ts; it also uses voice-h14).
  ['voice-p1', 'Your bank already answers you on your phone.', 'en', 'easy and friendly, giving credit where it is due', NARRATOR, 'cedar'],
  ['voice-p2', 'But some things still bring you to the branch.', 'en', 'matter-of-fact, a small shrug', NARRATOR, 'cedar'],
  ['voice-p3', 'So now, the branch has someone who listens too.', 'en', 'lighter, good news', NARRATOR, 'cedar'],
  ['voice-p4', 'Say it the way you say it. She takes it down in your own words.', 'en', 'warm and reassuring; a beat between the two sentences', NARRATOR, 'cedar'],
  ['voice-p5', 'The customer is heard. The staff receive it complete.', 'en', 'clear and even; a beat between the two sentences', NARRATOR, 'cedar'],
  ['voice-p6', 'In English and in Pidgin today. Yorùbá, Igbo and Hausa are coming.', 'en', 'plain and honest; a beat between the two sentences', NARRATOR, 'cedar'],
  ['voice-p7', 'Nothing is replaced. Your app. Your staff. And now, Assisa.', 'en', 'warm and sure; a clear beat after each short sentence', NARRATOR, 'cedar'],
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
