// Storyboard stills: one picture per moment, to look over the film without rendering all of it.
//
//   node scripts/stills.mjs <composition> <out-folder> <frame> [frame…]
//   node scripts/stills.mjs Explainer-16x9 ../../docs/private/film/stills 15 220 480
//
// Bundles once, then renders each frame as a PNG named <composition>-<frame>.png.
// STILL_SCALE=0.5 makes half-size stills (quick, for a contact sheet).
import { bundle } from '@remotion/bundler'
import { renderStill, selectComposition } from '@remotion/renderer'
import { mkdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const [id, out, ...frames] = process.argv.slice(2)
if (!id || !out || !frames.length) {
  console.error('usage: node scripts/stills.mjs <composition> <out-folder> <frame> [frame…]')
  process.exit(2)
}
const app = join(dirname(fileURLToPath(import.meta.url)), '..')
mkdirSync(resolve(out), { recursive: true })
const serveUrl = await bundle({ entryPoint: join(app, 'src', 'index.ts') })
const chromiumOptions = { gl: 'angle' }
const composition = await selectComposition({ serveUrl, id, chromiumOptions, port: 3211 })
for (const frame of frames.map(Number)) {
  const output = join(resolve(out), `${id}-${String(frame).padStart(4, '0')}.png`)
  await renderStill({ composition, serveUrl, output, frame, chromiumOptions, port: 3211, scale: Number(process.env.STILL_SCALE || 1) })
  console.log(output)
}
