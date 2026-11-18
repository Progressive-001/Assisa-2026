// Stills: one picture per moment, to look over a cut without rendering all of it.
//
//   node scripts/stills.mjs <out-folder> <composition> <frame>… [-- <composition> <frame>…]
//   STILL_SCALE=0.5 node scripts/stills.mjs ../../docs/private/film/stills Film-16x9 30 255 600 -- Film-9x16 30 255
//
// Bundles once, then renders each frame as a PNG named <composition>-<frame>.png.
// STILL_SCALE=0.5 makes half-size stills (quick, for a contact sheet).
import { bundle } from '@remotion/bundler'
import { renderStill, selectComposition } from '@remotion/renderer'
import { mkdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const [out, ...rest] = process.argv.slice(2)
const groups = rest
  .join(' ')
  .split(' -- ')
  .map((g) => g.trim().split(/\s+/))
  .filter((g) => g.length > 1)
if (!out || !groups.length) {
  console.error('usage: node scripts/stills.mjs <out-folder> <composition> <frame>… [-- <composition> <frame>…]')
  process.exit(2)
}
const app = join(dirname(fileURLToPath(import.meta.url)), '..')
mkdirSync(resolve(out), { recursive: true })
const serveUrl = await bundle({ entryPoint: join(app, 'src', 'index.ts') })
const chromiumOptions = { gl: 'angle' }
for (const [id, ...frames] of groups) {
  const composition = await selectComposition({ serveUrl, id, chromiumOptions, port: 3211 })
  for (const frame of frames.map(Number)) {
    const output = join(resolve(out), `${id}-${String(frame).padStart(4, '0')}.png`)
    await renderStill({ composition, serveUrl, output, frame, chromiumOptions, port: 3211, scale: Number(process.env.STILL_SCALE || 1), timeoutInMilliseconds: 120000 })
    console.log(output)
  }
}
