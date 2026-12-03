// Reading the printed words off a page's image, for a scan or a PDF whose words are drawn as shapes:
// Tesseract, as in the browser (ocrReader in src/features/forms/prepare.ts), here in Node. The English
// data (about 4 MB) is fetched once and kept in the test folder. Free: no account, no key.

import { createCanvas } from '@napi-rs/canvas'
import { join } from 'node:path'
import { ensure, ROOT } from './app.mjs'
import { pixelsOf } from './pdf.mjs'

/** Makes the reader. `findBlocks` is the app's own (layout.ts): the coloured tabs and bars. */
export async function startOcr(findBlocks) {
  const t = await import('tesseract.js')
  const cachePath = ensure(join(ROOT, '.tesseract'))
  const make = async (mode) => {
    const w = await t.createWorker('eng', 1, { cachePath })
    await w.setParameters({ tessedit_pageseg_mode: mode === 'page' ? t.PSM.SPARSE_TEXT : t.PSM.SINGLE_BLOCK })
    return w
  }
  const page = await make('page')
  const tabs = await make('tabs')
  const png = (canvas) => canvas.toBuffer('image/png')

  return {
    async read(canvas) {
      const W = canvas.width
      const H = canvas.height
      const out = []
      const keep = (found, x = 0, y = 0, scale = 1) => {
        for (const f of found) {
          if (f.confidence < 40 || !/[\p{L}\p{N}]/u.test(f.text)) continue
          const box = { x: (x + f.bbox.x0 / scale) / W, y: (y + f.bbox.y0 / scale) / H, w: (f.bbox.x1 - f.bbox.x0) / scale / W, h: (f.bbox.y1 - f.bbox.y0) / scale / H }
          const mid = { x: box.x + box.w / 2, y: box.y + box.h / 2 }
          if (out.some((o) => mid.x > o.box.x && mid.x < o.box.x + o.box.w && mid.y > o.box.y && mid.y < o.box.y + o.box.h)) continue
          out.push({ text: f.text.slice(0, 160), box })
        }
      }
      // Light words on a coloured tab or bar: the colours turned around, at twice the size.
      const blocks = findBlocks(pixelsOf(canvas))
      const read = []
      for (const b of blocks) {
        const crop = createCanvas(b.w * 2, b.h * 2)
        const g = crop.getContext('2d')
        g.drawImage(canvas, b.x, b.y, b.w, b.h, 0, 0, crop.width, crop.height)
        const img = g.getImageData(0, 0, crop.width, crop.height)
        for (let i = 0; i < img.data.length; i += 4) {
          const grey = 255 - Math.round(0.299 * img.data[i] + 0.587 * img.data[i + 1] + 0.114 * img.data[i + 2])
          img.data[i] = img.data[i + 1] = img.data[i + 2] = grey
        }
        g.putImageData(img, 0, 0)
        read.push({ found: (await tabs.recognize(png(crop))).data.words, b })
      }
      const onPage = (await page.recognize(png(canvas))).data.words
      for (const { found, b } of read) keep(found, b.x, b.y, 2)
      const onTab = (f) => blocks.some((b) => (f.bbox.x0 + f.bbox.x1) / 2 > b.x && (f.bbox.x0 + f.bbox.x1) / 2 < b.x + b.w && (f.bbox.y0 + f.bbox.y1) / 2 > b.y && (f.bbox.y0 + f.bbox.y1) / 2 < b.y + b.h)
      keep(onPage.filter((f) => !onTab(f)))
      return out.slice(0, 900)
    },
    async end() {
      await Promise.all([page.terminate(), tabs.terminate()])
    },
  }
}
