// DEV ONLY. Measures how well the on-device listening model hears: the same model, the same pinned
// files and the same settings as the tablet (src/features/voice/stt/listening-model.json), run here.
// It is never part of the build and is not shipped to visitors.
//
//   npm run listen:measure -- <folder> [--device cpu|webgpu] [--model <folder under public/models>]
//
// --device is where the model runs here (default cpu; webgpu or others only where onnxruntime-node has them),
// --model is a model folder under public/models to compare with the pinned one (for example
// Xenova/whisper-small.en), run with the same settings.
//
// The folder holds WAV files and a transcripts.json that says what each one says:
//
//   { "ada-phone.wav": "zero eight zero three one two three four five six seven",
//     "tunde-complaint.wav": { "text": "i no get my money back", "language": "pcm" } }
//
// A text on its own is English. { "text": ..., "language": "en" | "pcm" } names the language. For each file
// it prints what was said, what was heard, the word error rate (0 is perfect) and the seconds it took, then,
// per language, the word error rate pooled over all the words (all the errors over all the words said) and a
// separate line for the names (each capitalised name said, and whether it was heard exactly). Numbers are
// compared as numbers, however they are written: "twenty thousand", "20,000" and "20000" are the same.
//
// NO NETWORK. It reads the model from public/models only (put there by `npm run listen:model`, which you
// run yourself), turns off every remote option of the model library, and makes any attempt to reach the
// network fail. If the model is not there it says so and stops: it never downloads anything, and it never
// shows made-up results.
//
// What it does not tell you: it runs on this computer's processor with onnxruntime-node, the tablet runs the
// same model in the browser (WebAssembly or its graphics card). The words heard should be the same or very
// close; the seconds are this computer's, not the tablet's.

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { averages, namesHeard, parseArgs, parseWav, readEntry, toRate, wordErrors } from './listening-measure.mjs'

const APP = join(dirname(fileURLToPath(import.meta.url)), '..')
const PINS = JSON.parse(readFileSync(join(APP, 'src', 'features', 'voice', 'stt', 'listening-model.json'), 'utf8'))
const MODELS = join(APP, 'public', 'models')

const stop = (message) => {
  console.error(`\n${message}\n`)
  process.exit(1)
}

let options
try {
  options = parseArgs(process.argv.slice(2))
} catch (error) {
  stop(error.message)
}
const { folder, device, model: modelFolder } = options
if (!folder) stop('Give the folder of WAV files: npm run listen:measure -- <folder> [--device cpu] [--model <folder under public/models>]\nIt holds the .wav files and a transcripts.json.')
const dir = resolve(folder)
if (!existsSync(dir) || !statSync(dir).isDirectory()) stop(`"${dir}" is not a folder.`)
if (!existsSync(join(dir, 'transcripts.json'))) stop(`There is no transcripts.json in "${dir}". It says what each WAV file says.`)

// The model, in public/models: every pinned file must be there with its pinned size.
const MODEL = modelFolder ?? PINS.model
// The pinned model: every pinned file, with its pinned size. Another model (--model): the folder must hold the
// files the library needs (its config, its tokenizer and an onnx folder), which is all that can be checked.
const missing = modelFolder
  ? ['config.json', 'tokenizer.json', 'onnx'].filter((f) => !existsSync(join(MODELS, MODEL, f))).map((path) => ({ path }))
  : PINS.files.filter((f) => {
      const file = join(MODELS, MODEL, f.path)
      return !existsSync(file) || statSync(file).size !== f.size
    })
if (missing.length) {
  stop(
    `The listening model ${MODEL} is not in ${MODELS} (missing or the wrong size: ${missing.map((f) => f.path).join(', ')}).\n` +
      'This script never downloads anything. Put the model there yourself with `npm run listen:model`, then run this again.'
  )
}

let transcripts
try {
  transcripts = JSON.parse(readFileSync(join(dir, 'transcripts.json'), 'utf8'))
} catch (error) {
  stop(`transcripts.json could not be read: ${error.message}`)
}
const names = Object.keys(transcripts)
if (!names.length) stop('transcripts.json lists no files.')
const onDisk = new Set(readdirSync(dir))
const absent = names.filter((n) => !onDisk.has(n))
if (absent.length) stop(`transcripts.json names files that are not in the folder: ${absent.join(', ')}`)

// Nothing may reach the network from here on.
globalThis.fetch = () => Promise.reject(new Error('the network is not used by this script'))

let pipeline
let env
try {
  ;({ pipeline, env } = await import('@huggingface/transformers'))
} catch (error) {
  stop(`@huggingface/transformers could not be loaded here (${error.message}). Run \`npm install\` at the top of the repository.`)
}
env.allowRemoteModels = false
env.allowLocalModels = true
env.localModelPath = `${MODELS}/`
env.useBrowserCache = false
env.useFSCache = false

let asr
try {
  // The same files as the browser's processor path: the small, quantized form (RUN.dtype).
  asr = await pipeline(PINS.run.task, MODEL, { dtype: PINS.run.dtype, device })
} catch (error) {
  stop(
    `The model could not be run in node on this computer on ${device} (${error.message}).\n` +
      'No results are shown: they would not be real. Measure it in the browser instead.'
  )
}

console.log(`Model: ${MODEL} (${PINS.run.dtype}) on ${device}, from ${MODELS}. No network.\n`)
const rows = []
for (const name of names) {
  const { text, language } = readEntry(name, transcripts[name])
  let heard = ''
  let seconds = 0
  try {
    const wav = parseWav(new Uint8Array(readFileSync(join(dir, name))))
    const audio = toRate(wav.samples, wav.rate)
    const started = performance.now()
    const result = await asr(audio, { chunk_length_s: PINS.run.chunkLengthS })
    seconds = (performance.now() - started) / 1000
    heard = (Array.isArray(result) ? result.map((r) => r.text).join(' ') : result.text).trim()
  } catch (error) {
    stop(`${name} could not be heard: ${error.message}`)
  }
  const { errors, words: said } = wordErrors(text, heard)
  const wer = said ? errors / said : errors
  const names = namesHeard(text, heard)
  rows.push({ name, language, wer, errors, words: said, seconds, names: names.names, namesHeard: names.heard })
  console.log(`${name}  [${language}]`)
  console.log(`  said:   ${text}`)
  console.log(`  heard:  ${heard}`)
  console.log(`  word error rate ${(wer * 100).toFixed(1)}% (${errors} of ${said} words)   ${seconds.toFixed(2)} s`)
  if (names.names) console.log(`  names: ${names.heard} of ${names.names} heard exactly${names.missed.length ? ` (not heard: ${names.missed.join(', ')})` : ''}`)
  console.log('')
}

console.log('By language')
for (const [language, a] of Object.entries(averages(rows))) {
  console.log(`  ${language === 'pcm' ? 'Pidgin (pcm)' : 'English (en)'}: ${a.files} file${a.files === 1 ? '' : 's'}, word error rate ${(a.pooledWer * 100).toFixed(1)}% pooled over ${a.words} words, ${a.seconds.toFixed(2)} s each`)
  console.log(`    names: ${a.names ? `${a.namesHeard} of ${a.names} heard exactly (${((a.namesHeard / a.names) * 100).toFixed(0)}%)` : 'none said'}`)
}
