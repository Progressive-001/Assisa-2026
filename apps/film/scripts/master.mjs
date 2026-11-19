// The last step: bring the film's sound to the level people expect online (-14 LUFS, peaks under
// -1.5 dB) without touching the picture. The video is copied as it is; only the sound is redone, so
// a change to the mix never needs the picture rendered again.
//
//   node scripts/master.mjs <rendered.mp4> <final.mp4>
//
// Two passes: the first measures the film's loudness, the second applies one steady gain from that
// measurement (so nothing pumps), and then the result is measured again and printed.
import { execFileSync, spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const [input, output] = process.argv.slice(2)
if (!input || !output) {
  console.error('usage: node scripts/master.mjs <rendered.mp4> <final.mp4>')
  process.exit(2)
}
const cli = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'node_modules', '@remotion', 'cli', 'remotion-cli.js')
const TARGET = 'I=-14:TP=-1.5:LRA=11'

/** Run loudnorm over a file and read what it measured (ffmpeg prints it as JSON at the end). */
function measure(file, filter) {
  const run = spawnSync('node', [cli, 'ffmpeg', '-hide_banner', '-i', file, '-vn', '-af', `${filter}:print_format=json`, '-f', 'null', '-'], { encoding: 'utf8' })
  const text = `${run.stdout}\n${run.stderr}`
  const json = text.slice(text.lastIndexOf('{'), text.lastIndexOf('}') + 1)
  return JSON.parse(json)
}

const first = measure(input, `loudnorm=${TARGET}`)
console.log(`as rendered: ${first.input_i} LUFS, peak ${first.input_tp} dB`)
const steady = `loudnorm=${TARGET}:measured_I=${first.input_i}:measured_TP=${first.input_tp}:measured_LRA=${first.input_lra}:measured_thresh=${first.input_thresh}:offset=${first.target_offset}:linear=true`
execFileSync('node', [cli, 'ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-i', input, '-c:v', 'copy', '-af', steady, '-ar', '48000', '-c:a', 'aac', '-b:a', '256k', '-movflags', '+faststart', output], { stdio: 'inherit' })
const after = measure(output, `loudnorm=${TARGET}`)
console.log(`mastered:    ${after.input_i} LUFS, peak ${after.input_tp} dB  →  ${output}`)
