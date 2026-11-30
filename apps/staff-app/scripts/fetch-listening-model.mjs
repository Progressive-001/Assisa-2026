// OPTIONAL. Puts the on-device listening model on this app's OWN server, so a tablet gets it from
// the bank's deployment rather than from Hugging Face. Without it every deployment still listens on
// the device: the tablet fetches the same pinned files from Hugging Face once and keeps them
// (src/features/voice/stt/listeningModel.ts). The WebAssembly the model runs on is always in the
// build (server/listeningRuntime.ts); this script copies it too, for a server that serves files by hand.
//
//   npm run listen:model              the small form of the model (works on any tablet), and the
//                                     WebAssembly it runs on (copied from node_modules)
//   npm run listen:model -- --gpu     also the larger form, used where the tablet has a usable
//                                     graphics card (faster; a much bigger download)
//   npm run listen:model -- --list    only lists the files: nothing is downloaded or copied
//
// THIS DOWNLOADS FROM HUGGING FACE (free, no key, nothing about any customer is sent). Run it
// yourself, on a machine with room for it; it is never run by tests, checks or the build. The files
// land in public/models, which git ignores: they are NOT committed. They must be in `public/models`
// when the app is built for the bank's deployment (`npm run build` copies `public/` into `dist/`),
// or copied to `/models/` on the server that serves the app.
//
// The model: Xenova/whisper-base.en (OpenAI's Whisper "base", English only, MIT licence). It follows
// Nigerian English less well than the cloud service did, and it does not follow Nigerian Pidgin.

import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const APP = join(dirname(fileURLToPath(import.meta.url)), '..')
// The same pinned files, sizes and SHA-256 as the tablet checks (one list for both).
const PINS = JSON.parse(readFileSync(join(APP, 'src', 'features', 'voice', 'stt', 'listening-model.json'), 'utf8'))
const MODEL = PINS.model
const FROM = `https://huggingface.co/${MODEL}/resolve/${encodeURIComponent(PINS.revision)}/`
const pinOf = (f) => PINS.files.find((p) => p.path === f)
const sha256 = (path) => createHash('sha256').update(readFileSync(path)).digest('hex')
const OUT = join(APP, 'public', 'models')
const args = process.argv.slice(2)
const listOnly = args.includes('--list')
const gpu = args.includes('--gpu')

const SMALL = PINS.files.map((p) => p.path)
const LARGE = ['onnx/encoder_model.onnx', 'onnx/decoder_model_merged.onnx']
const RUNTIME = ['ort-wasm-simd-threaded.jsep.mjs', 'ort-wasm-simd-threaded.jsep.wasm']

const files = [...SMALL, ...(gpu ? LARGE : [])]
const mb = (bytes) => `${(bytes / 1024 / 1024).toFixed(1)} MB`
const sizeOf = (path) => (existsSync(path) ? statSync(path).size : 0)

console.log(`On-device listening model: ${MODEL}${gpu ? ' (small and large forms)' : ' (small form)'}`)
console.log(`Into: ${OUT}\n`)
for (const f of files) console.log(`  ${sizeOf(join(OUT, MODEL, f)) ? 'have    ' : 'to fetch'}  ${MODEL}/${f}`)
for (const f of RUNTIME) console.log(`  ${sizeOf(join(OUT, 'ort', f)) ? 'have    ' : 'to copy '}  ort/${f}`)
if (listOnly) process.exit(0)

// The WebAssembly the model runs on: already on this machine (it came with `npm install`).
let runtimeDir
try {
  runtimeDir = join(dirname(createRequire(import.meta.url).resolve('@huggingface/transformers')), '..', 'dist')
  if (!existsSync(join(runtimeDir, RUNTIME[1]))) runtimeDir = dirname(createRequire(import.meta.url).resolve('@huggingface/transformers'))
} catch {
  console.error('\n@huggingface/transformers is not installed: run `npm install` at the top of the repository first.')
  process.exit(1)
}
mkdirSync(join(OUT, 'ort'), { recursive: true })
for (const f of RUNTIME) {
  const from = join(runtimeDir, f)
  if (!existsSync(from)) {
    console.error(`\nCouldn't find ${f} in ${runtimeDir}.`)
    process.exit(1)
  }
  copyFileSync(from, join(OUT, 'ort', f))
}

console.log(`\nDownloading from ${FROM} …`)
for (const f of files) {
  const to = join(OUT, MODEL, f)
  if (sizeOf(to)) continue
  mkdirSync(dirname(to), { recursive: true })
  let res
  try {
    res = await fetch(`${FROM}${f}`)
  } catch (e) {
    console.error(`\nCouldn't reach Hugging Face (${e instanceof Error ? e.message : e}). Nothing was left half-written; run it again.`)
    process.exit(1)
  }
  if (!res.ok) {
    console.error(`  not fetched (${res.status}): ${f}`)
    process.exit(1)
  }
  writeFileSync(to, new Uint8Array(await res.arrayBuffer()))
  console.log(`  fetched  ${mb(sizeOf(to)).padStart(9)}  ${f}`)
}

// Each pinned file must be exactly the one written down: a changed one is removed, never used.
for (const f of SMALL) {
  const to = join(OUT, MODEL, f)
  const pin = pinOf(f)
  if (sizeOf(to) !== pin.size || sha256(to) !== pin.sha256) {
    rmSync(to, { force: true })
    console.error(`
${f} is not the pinned file (size or SHA-256 differ). It was removed; nothing changed was kept.`)
    process.exit(1)
  }
}

// A file that isn't what it should be is worse than a missing one: check before saying it is done.
try {
  JSON.parse(readFileSync(join(OUT, MODEL, 'config.json'), 'utf8'))
} catch {
  console.error('\nconfig.json did not come back as it should. Delete public/models and run this again.')
  process.exit(1)
}
const total = [...files.map((f) => join(OUT, MODEL, f)), ...RUNTIME.map((f) => join(OUT, 'ort', f))].reduce((sum, path) => sum + sizeOf(path), 0)
console.log(`\nDone: ${mb(total)} in public/models (not committed: git ignores it).`)
console.log('Build the app with these files in place, or copy public/models to /models/ on the server that serves it.')
console.log('Then check on the real tablet: Voice settings → Private listening should say "Ready".')
