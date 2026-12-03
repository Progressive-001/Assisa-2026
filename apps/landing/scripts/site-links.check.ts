// A check that no link on the website can lead nowhere, and that every address that used to be a page
// still leads somewhere. Run: npm run check:links --workspace=@assisa/landing  (after a build, it also checks dist/)
//
// It checks, without opening a browser or the network:
//   · every address in MOVED_PAGES (src/data/pages.ts) has the same redirect in vercel.json, no more and
//     no fewer, goes to a page that exists (and to a part of it that exists), and is not itself a page;
//   · every internal link written in the code, and in the FAQ answers, goes to a page in the list of
//     pages (not to an address that has moved), and to a part ("#...") that some page defines;
//   · if the site has been built: every page has its HTML file and a line in sitemap.xml, and no moved
//     address is listed there.
// Links built from a value at run time (`to={`#faq-${id}`}`) cannot be read here and are counted, not checked.

import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { MOVED_PAGES, SITE_PAGES } from '../src/data/pages.ts'
import { ASSISA_AGENT } from '../src/data/products.ts'
import { SITE_ORIGIN } from '../src/data/site.ts'

const root = fileURLToPath(new URL('..', import.meta.url))
const src = join(root, 'src')
const problems: string[] = []
const problem = (text: string) => problems.push(text)

const pagePaths = new Set(SITE_PAGES.map((page) => page.path))

// The text of every source file, so a part ("#how") can be matched against the ids the pages define.
const files = (readdirSync(src, { recursive: true }) as string[])
  .filter((name) => /\.(ts|tsx)$/.test(name))
  .map((name) => ({ name: relative(root, join(src, name)).replace(/\\/g, '/'), text: readFileSync(join(src, name), 'utf8') }))
const everything = files.map((file) => file.text).join('\n')

const partExists = (part: string) => {
  const id = part.replace(/^#/, '')
  if (!id) return true
  // id="x", id: 'x', or id: `x`
  return new RegExp(`\\bid(?:=|:)\\s*\\{?\\s*["'\`]${id.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')}["'\`]`).test(everything)
}

/** Where a link goes: the page's path, and the part after "#" if it has one. */
const split = (to: string) => {
  const at = to.indexOf('#')
  return at === -1 ? { path: to, part: '' } : { path: to.slice(0, at) || '', part: to.slice(at) }
}

// 1. The redirects.
const settings = JSON.parse(readFileSync(join(root, 'vercel.json'), 'utf8')) as { redirects?: { source: string; destination: string }[] }
const redirects = new Map((settings.redirects ?? []).map((rule) => [rule.source, rule.destination]))
for (const [from, to] of Object.entries(MOVED_PAGES)) {
  if (redirects.get(from) !== to) problem(`vercel.json must redirect ${from} to ${to} (it has ${redirects.get(from) ?? 'no redirect'}).`)
  const { path, part } = split(to)
  if (!pagePaths.has(path)) problem(`${from} is sent to ${to}, which is not a page.`)
  if (part && !partExists(part)) problem(`${from} is sent to ${to}, but no page has an id for ${part}.`)
  if (pagePaths.has(from)) problem(`${from} is both a page and a moved address.`)
  if (from in MOVED_PAGES && to in MOVED_PAGES) problem(`${from} goes to ${to}, which has moved too: send it to the final page.`)
}
for (const from of redirects.keys()) {
  if (!(from in MOVED_PAGES)) problem(`vercel.json redirects ${from}, which is not in MOVED_PAGES (src/data/pages.ts): add it there, or remove the redirect.`)
}

// 2. The links in the code.
const AGENT = ASSISA_AGENT.to
const LITERALS = [
  /\b(?:to|href)=\{?\s*(["'`])(\/[^"'`]*|#[^"'`]*)\1/g, // to="/x"  to={'/x'}  href="/x"
  /\bto:\s*(["'`])(\/[^"'`]*|#[^"'`]*)\1/g, // { to: '/x' }
  /(\])\((\/[^)\s]*)\)/g, // [words](/x) in an FAQ answer
]
let dynamic = 0
let checked = 0
for (const file of files) {
  if (file.name.startsWith('src/ui/organisms/kiosk/') || file.name.startsWith('src/ui/organisms/stageshow/')) continue
  for (const pattern of LITERALS) {
    for (const match of file.text.matchAll(pattern)) {
      const to = match[2].replace('${ASSISA_AGENT.to}', AGENT).replace('${AGENT}', AGENT)
      if (to.includes('${')) {
        dynamic++
        continue
      }
      checked++
      const where = `${file.name}: link to ${to}`
      if (to === '/') continue
      const { path, part } = split(to)
      if (path && !pagePaths.has(path)) {
        problem(path in MOVED_PAGES ? `${where} uses an address that has moved: link to ${MOVED_PAGES[path]}.` : `${where} is not a page.`)
        continue
      }
      if (part && !partExists(part)) problem(`${where}: no id for ${part} on any page.`)
    }
  }
}

// 3. The built site, if there is one.
const dist = join(root, 'dist')
let built = false
if (existsSync(join(dist, 'index.html'))) {
  built = true
  const sitemap = existsSync(join(dist, 'sitemap.xml')) ? readFileSync(join(dist, 'sitemap.xml'), 'utf8') : ''
  for (const page of SITE_PAGES) {
    const file = page.path === '/' ? 'index.html' : `${page.path.slice(1)}.html`
    if (!existsSync(join(dist, file))) problem(`dist/${file} is missing: ${page.path} would be a 404.`)
    const address = `${SITE_ORIGIN}${page.path === '/' ? '/' : page.path}`
    if (!sitemap.includes(`<loc>${address}</loc>`)) problem(`sitemap.xml does not list ${address}.`)
  }
  for (const from of Object.keys(MOVED_PAGES)) {
    if (sitemap.includes(`<loc>${SITE_ORIGIN}${from}</loc>`)) problem(`sitemap.xml lists ${from}, which has moved.`)
    if (existsSync(join(dist, `${from.slice(1)}.html`))) problem(`dist has a file for ${from}, which has moved: the redirect would never run.`)
  }
  if (!existsSync(join(dist, '404.html'))) problem('dist/404.html is missing.')
}

assert.equal(problems.length, 0, `\n${problems.map((text) => `  · ${text}`).join('\n')}\n`)
console.log(
  `site-links: ${Object.keys(MOVED_PAGES).length} moved addresses redirect to a page that exists; ${checked} links checked` +
    ` (${dynamic} built at run time, not checked); ${built ? 'dist/ and sitemap.xml checked' : 'dist/ not built, not checked'}.`,
)
