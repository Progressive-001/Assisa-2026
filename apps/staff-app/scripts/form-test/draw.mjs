// Draws where Assisa's current code puts each box on each page of a form, named, over the page: a free
// way to look at placement. The saved reading is run through the app's current normalise and placement
// code (as `score --source replaced` does). The key's boxes, if there is a key, are drawn as thin grey
// outlines for comparison.
//
//   node scripts/form-test/draw.mjs [15 06 ...] [--file <reading.json>] [--out <folder>]
//
// Out: <folder>/<form>/page-N.png (default folder: overlays/label-first). Never calls the reader.

import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createCanvas, loadImage } from '@napi-rs/canvas'
import { chooseForms, ensure, KEYS, loadApp, options, OVERLAYS, PREPARED, READINGS } from './app.mjs'

const { flags, rest } = options(process.argv.slice(2), ['file', 'out'])
const app = await loadApp()
const { replace } = await app.load('/scripts/form-test/replace.ts')
const out = flags.out ? String(flags.out) : join(OVERLAYS, 'label-first')

function newest(form) {
  const dir = join(READINGS, form)
  if (!existsSync(dir)) return undefined
  const files = readdirSync(dir).filter((f) => f.endsWith('.json') && !f.includes('-mock')).sort()
  return files.length ? join(dir, files[files.length - 1]) : undefined
}

const COLOURS = ['#c2185b', '#1565c0', '#2e7d32', '#ef6c00', '#6a1b9a', '#00838f']

for (const form of chooseForms(rest)) {
  const file = flags.file && rest.length === 1 ? String(flags.file) : newest(form)
  const manifestPath = join(PREPARED, form, 'manifest.json')
  if (!file || !existsSync(manifestPath)) {
    console.log(`${form.slice(0, 2)}  no reading or not prepared`)
    continue
  }
  const saved = JSON.parse(readFileSync(file, 'utf8'))
  if (!saved.ok) continue
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
  const pages = manifest.files.map((f) => ({ w: f.w, h: f.h, bytes: f.bytes, layout: f.layout && existsSync(join(PREPARED, form, f.layout)) ? JSON.parse(readFileSync(join(PREPARED, form, f.layout), 'utf8')) : undefined }))
  const made = replace(saved.raw, form, pages)
  const fields = made.ok ? made.form.fields : []
  const keyPath = join(KEYS, `${form}.json`)
  const key = existsSync(keyPath) ? JSON.parse(readFileSync(keyPath, 'utf8')).boxes ?? [] : []
  const dir = ensure(join(out, form))
  for (const [i, f] of manifest.files.entries()) {
    const n = i + 1
    const image = await loadImage(readFileSync(join(PREPARED, form, f.file ?? `page-${n}.jpg`)))
    const canvas = createCanvas(image.width, image.height)
    const g = canvas.getContext('2d')
    g.drawImage(image, 0, 0)
    g.font = `${Math.max(10, Math.round(image.width / 120))}px sans-serif`
    g.textBaseline = 'bottom'
    g.lineWidth = 1
    g.strokeStyle = '#888'
    for (const k of key.filter((k) => k.page === n)) g.strokeRect(k.box.x * image.width, k.box.y * image.height, k.box.w * image.width, k.box.h * image.height)
    let c = 0
    for (const d of fields) {
      const p = d.place
      if (!p || (p.page ?? 1) !== n) continue
      const colour = COLOURS[c++ % COLOURS.length]
      const draw = (b, tag) => {
        if (!b) return
        const x = b.x * image.width
        const y = b.y * image.height
        g.lineWidth = 2
        g.strokeStyle = colour
        g.fillStyle = `${colour}33`
        g.fillRect(x, y, b.w * image.width, b.h * image.height)
        g.strokeRect(x, y, b.w * image.width, b.h * image.height)
        const width = g.measureText(tag).width + 4
        g.fillStyle = colour
        g.fillRect(x, y - 13, width, 13)
        g.fillStyle = '#fff'
        g.fillText(tag, x + 2, y)
      }
      draw(p.box, String(d.label ?? d.key).slice(0, 28))
      for (const [option, b] of Object.entries(p.ticks ?? {})) draw(b, String(option).slice(0, 14))
    }
    writeFileSync(join(dir, `page-${n}.png`), canvas.toBuffer('image/png'))
  }
  console.log(`${form.slice(0, 2)}  drawn in ${dir}`)
}
await app.close()
