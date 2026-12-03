// Shared by every step of the form test: where the files are, how to list the forms, and how to load
// the app's own code (the same files the staff app and its server use) without starting any server.
// Nothing here spends money or reads a secret.

import { existsSync, mkdirSync, readdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

export const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
const REPO = resolve(APP, '..', '..')

/** Everything the test makes or reads lives here (git-ignored: docs/private). FORM_TEST_DIR moves it. */
export const ROOT = resolve(process.env.FORM_TEST_DIR ?? join(REPO, 'docs', 'private', 'test-forms'))
export const SOURCES = join(ROOT, 'real-2026-12-03')
export const PREPARED = join(ROOT, 'prepared')
export const READINGS = join(ROOT, 'readings')
export const KEYS = join(ROOT, 'keys')
export const OVERLAYS = join(ROOT, 'overlays')

export const ensure = (dir) => {
  mkdirSync(dir, { recursive: true })
  return dir
}

/** The test forms: file names without their extension ("01-access-account-opening"), in order. */
export function listForms() {
  if (!existsSync(SOURCES)) return []
  return readdirSync(SOURCES)
    .filter((f) => /\.(pdf|docx)$/i.test(f))
    .sort()
    .map((f) => f.replace(/\.(pdf|docx)$/i, ''))
}

/** The forms asked for on the command line ("01", "11", or a whole name), or all of them. */
export function chooseForms(wanted) {
  const all = listForms()
  if (!wanted.length) return all
  const chosen = []
  for (const w of wanted) {
    const hit = all.find((f) => f === w || f.startsWith(`${w}-`))
    if (!hit) throw new Error(`No test form called "${w}". Forms: ${all.map((f) => f.slice(0, 2)).join(', ')}`)
    if (!chosen.includes(hit)) chosen.push(hit)
  }
  return chosen
}

/** Plain command-line options: --flag, --name value, and the rest as words. */
export function options(argv, withValue = []) {
  const flags = {}
  const rest = []
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a.startsWith('--')) {
      const name = a.slice(2)
      if (withValue.includes(name)) flags[name] = argv[++i]
      else flags[name] = true
    } else rest.push(a)
  }
  return { flags, rest }
}

/** The app's own code, loaded the way the voice scripts do it (vite reads the TypeScript). */
export async function loadApp() {
  const vite = await createServer({ root: APP, configFile: false, appType: 'custom', logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true, include: [] } })
  return { load: (path) => vite.ssrLoadModule(path), close: () => vite.close() }
}
