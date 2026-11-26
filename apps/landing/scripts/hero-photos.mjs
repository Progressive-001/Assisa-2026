// Makes the hero photo small enough to load fast.
//
//   node apps/landing/scripts/hero-photos.mjs <branch.png>
//
// The hero shows one photo, the branch hall (its second card is the short story's own poster,
// public/hero/v1/film-poster.jpg, which this script does not make). For each photo it writes AVIF
// and WebP at three widths to public/hero/<VERSION>/, and a tiny blurred preview (a few hundred
// bytes) into src/data/heroPhotos.ts, so the page shows something at once.
// Files under /hero/<VERSION>/ are cached for a year: when the photos change, bump VERSION.
// Uses sharp, which comes with the staff app's dependencies.
import { mkdirSync, writeFileSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const VERSION = 'v1'
const WIDTHS = [640, 1024, 1536]
const NAMES = ['branch']

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const out = join(root, 'public', 'hero', VERSION)
const sources = process.argv.slice(2)
if (sources.length !== NAMES.length) {
  console.error(`Give ${NAMES.length} photos, in order: ${NAMES.join(', ')}`)
  process.exit(1)
}
mkdirSync(out, { recursive: true })

const photos = {}
for (const [i, name] of NAMES.entries()) {
  const src = sharp(sources[i]).rotate()
  const { width, height } = await src.metadata()
  for (const w of WIDTHS) {
    const sized = src.clone().resize({ width: Math.min(w, width) })
    await sized.clone().avif({ quality: 52, effort: 6 }).toFile(join(out, `${name}-${w}.avif`))
    await sized.clone().webp({ quality: 74, effort: 6 }).toFile(join(out, `${name}-${w}.webp`))
    const kb = (f) => Math.round(statSync(join(out, f)).size / 1024)
    console.log(`${name}-${w}: avif ${kb(`${name}-${w}.avif`)} KB, webp ${kb(`${name}-${w}.webp`)} KB`)
  }
  const tiny = await src.clone().resize({ width: 40 }).blur(1.2).webp({ quality: 45 }).toBuffer()
  photos[name] = { ratio: +(width / height).toFixed(4), preview: `data:image/webp;base64,${tiny.toString('base64')}` }
  console.log(`${name} preview: ${tiny.length} bytes`)
}

const data = `// Made by scripts/hero-photos.mjs. Run it again (and bump its VERSION) when the photos change.
export const HERO_PHOTO_BASE = '/hero/${VERSION}'
export const HERO_PHOTO_WIDTHS = ${JSON.stringify(WIDTHS)}

/** Width over height, and a tiny blurred preview shown while the photo loads. */
export const HERO_PHOTOS = ${JSON.stringify(photos, null, 2).replace(/"(\w+)":/g, '$1:').replace(/"/g, "'")} as const
`
writeFileSync(join(root, 'src', 'data', 'heroPhotos.ts'), data)
