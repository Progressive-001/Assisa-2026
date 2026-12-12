// Assisa has one voice, hers. The browser's built-in voice is never used, in any app.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const APPS = join(import.meta.dirname, '../../..')

function sources(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name)
    if (entry.isDirectory()) return entry.name === '__tests__' ? [] : sources(path)
    return /\.(ts|tsx|js|mjs)$/.test(entry.name) ? [path] : []
  })
}

describe("the browser's built-in voice", () => {
  it.each(['form-first', 'staff-app', 'landing'])('is used nowhere in %s', (app) => {
    const files = sources(join(APPS, app, 'src'))
    expect(files.length).toBeGreaterThan(20)
    expect(files.filter((path) => /speechSynthesis|SpeechSynthesisUtterance/.test(readFileSync(path, 'utf8')))).toEqual([])
  })
})
