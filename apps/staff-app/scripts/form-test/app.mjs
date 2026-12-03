// Shared by every step of the form test: where the files are, how to list the forms, and how to load
// the app's own code (the same files the staff app and its server use) without starting any server.
// Nothing here spends money or reads a secret.

import { spawnSync } from 'node:child_process'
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

/** Refuse a data folder that git would track: the forms, readings and keys must never be committed.
 *  A folder in no git repository at all is fine (nothing can commit it). Throws with a plain reason. */
export function requireIgnored(dir) {
  let at = resolve(dir)
  while (!existsSync(at) && dirname(at) !== at) at = dirname(at)
  const git = spawnSync('git', ['-C', at, 'check-ignore', '-q', resolve(dir)], { encoding: 'utf8' })
  if (git.error) throw new Error(`Could not run git to check that ${dir} is git-ignored: ${git.error.message}`)
  // 0: ignored. 1: inside a repository and not ignored. 128: not inside a repository.
  if (git.status === 1) throw new Error(`${dir} is not git-ignored, so its forms and readings could be committed. Use a folder that is (docs/private/ is).`)
  if (git.status !== 0 && git.status !== 128) throw new Error(`git could not say whether ${dir} is ignored (exit ${git.status}). Nothing was started.`)
}

/** How the app's code is loaded: vite reads the TypeScript. It reads no env file at all (envDir: false),
 *  so no key or setting from apps/staff-app/.env* can reach the code being tested. */
export const viteOptions = (root) => ({ root, configFile: false, envDir: false, appType: 'custom', logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true, include: [] } })

/** The app's own code, loaded the way the voice scripts do it. */
export async function loadApp() {
  requireIgnored(ROOT)
  const vite = await createServer(viteOptions(APP))
  return { load: (path) => vite.ssrLoadModule(path), close: () => vite.close() }
}
