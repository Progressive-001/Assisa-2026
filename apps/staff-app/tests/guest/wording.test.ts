// The customer still fills in the form, by voice or text. Assisa makes it easy; it never removes it.
// Lines that say otherwise work against the product, so they fail here, in the app and on the website.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

const APPS = join(__dirname, '../../..')
const ROOTS = ['staff-app/src', 'staff-app/index.html', 'landing/src', 'landing/index.html']

const WRONG: RegExp[] = [
  /form[\s-]?free/i,
  /remove the form/i,
  /without (?:the|a) forms?\b/i,
  /without filling in the form/i,
  /without the forms in the way/i,
  /forms? stop people/i,
  /have to fill[^.?!]*\bat all\b/i,
  /no forms?, no jargon/i,
  /fill(?:s|ing)? itself/i,
  /won[’']t type into it/i,
]

function files(path: string): string[] {
  if (statSync(path).isFile()) return [path]
  return readdirSync(path).flatMap((name) => files(join(path, name)))
}

describe('wording', () => {
  it('never says Assisa removes or replaces the form', () => {
    const found: string[] = []
    for (const file of ROOTS.flatMap((root) => files(join(APPS, root)))) {
      if (!/\.(tsx?|html|css)$/.test(file)) continue
      readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
        for (const re of WRONG) if (re.test(line)) found.push(`${relative(APPS, file)}:${i + 1}  ${line.trim()}`)
      })
    }
    expect(found).toEqual([])
  })
})
