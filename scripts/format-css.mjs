// Formats the stylesheets in apps/*/src/styles the way this project writes CSS.
//
//   npm run format:css            rewrite the files
//   npm run format:css -- --check list files that need formatting (exit code 1 if any)
//
// The formatting itself lives in `css-format.mjs`, so a script that generates a stylesheet can write
// it already formatted instead of leaving the job to whoever remembers to run this afterwards.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { formatCss } from './css-format.mjs'

const check = process.argv.includes('--check')

const files = readdirSync('apps', { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .flatMap((d) => {
    const dir = join('apps', d.name, 'src', 'styles')
    try {
      return readdirSync(dir, { recursive: true }).filter((f) => f.endsWith('.css')).map((f) => join(dir, f))
    } catch {
      return []
    }
  })

let changed = 0
for (const file of files) {
  const before = readFileSync(file, 'utf8').replace(/\r\n/g, '\n')
  const after = formatCss(before)
  if (after === before) continue
  changed++
  if (check) console.log(`needs formatting: ${file}`)
  else writeFileSync(file, after)
}
console.log(check ? `${changed} of ${files.length} files need formatting` : `formatted ${changed} of ${files.length} files`)
if (check && changed) process.exit(1)
