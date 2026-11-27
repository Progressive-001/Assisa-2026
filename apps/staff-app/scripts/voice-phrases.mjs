// Writes the phrase list: every fixed line Assisa can say in her own voice, English and Nigerian
// Pidgin (src/features/voice/phrases.ts), to docs/voice/phrases.csv at the top of the repository.
// Free: nothing is asked of any service. A test fails when the file is out of date, so run this
// after changing any line in the language files, and commit the file.
//
//   npm run voice:phrases

import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

const APP = join(dirname(fileURLToPath(import.meta.url)), '..')
const OUT = join(APP, '..', '..', 'docs', 'voice', 'phrases.csv')

const vite = await createServer({ root: APP, configFile: false, appType: 'custom', logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true, include: [] } })
const { phraseList, phrasesCsv } = await vite.ssrLoadModule('/src/features/voice/phrases.ts')
await vite.close()

mkdirSync(dirname(OUT), { recursive: true })
writeFileSync(OUT, phrasesCsv())
const all = phraseList()
const list = all.filter((p) => !p.piece)
const en = list.filter((p) => p.language === 'en').length
console.log(`${list.length} fixed lines (${en} English, ${list.length - en} Pidgin; ${list.filter((p) => p.frequent).length} marked to record first), and ${all.length - list.length} pieces for "Read it to me", in ${OUT}.`)
