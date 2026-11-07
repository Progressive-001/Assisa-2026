// Adds (or updates) a staff account, and prints the STAFF_ACCOUNTS setting to paste into Vercel.
// Accounts are provisioned by the Assisa team; staff never register themselves.
//
//   npm run staff:add -- --email a.johnson@examplebank.com --name "A. Johnson" --branch "Ikoyi Branch" --role staff
//   npm run staff:add -- --email … --name … --branch … --role manager --generate   (makes a strong password)
//   npm run staff:add -- --remove a.johnson@examplebank.com
//
// Options: --domains examplebank.com (or ALLOWED_STAFF_DOMAINS) refuses emails outside the bank's
// domains; --file <path> is the accounts list kept on this machine (default staff-accounts.local.json,
// which git ignores). The password is asked for without showing it (or read from the first line of
// piped input), and only its scrypt hash is kept. Run from apps/staff-app or the repo root.

import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { runnerImport } from 'vite'

const here = dirname(fileURLToPath(import.meta.url))
const { module: accounts } = await runnerImport(resolve(here, '../server/staffAccounts.ts'), { configFile: false, logLevel: 'error' })
const { domainAllowed, domainOf, generatePassword, hashPassword, MAX_PASSWORD, MIN_PASSWORD, normalEmail, parseAccounts, parseDomains, removeAccount, upsertAccount } = accounts

const { values: args } = parseArgs({
  options: {
    email: { type: 'string' },
    name: { type: 'string' },
    branch: { type: 'string' },
    role: { type: 'string', default: 'staff' },
    remove: { type: 'string' },
    domains: { type: 'string' },
    file: { type: 'string', default: resolve(here, '../staff-accounts.local.json') },
    generate: { type: 'boolean', default: false },
  },
})

const stop = (message) => {
  console.error(`\n  ${message}\n`)
  process.exit(1)
}

const domains = parseDomains(args.domains ?? process.env.ALLOWED_STAFF_DOMAINS)
const file = resolve(args.file)
const raw = existsSync(file) ? readFileSync(file, 'utf8') : '[]'
// What is on file already (every complete entry).
const read = parseAccounts(raw)
if (read.problems.length) stop(`${file} has problems: ${read.problems.join('; ')}. Fix or move it, then try again.`)
const known = read.accounts

/** Asks for a line without echoing it (on a terminal), or reads the first line of piped input. */
function askHidden(question) {
  return new Promise((done) => {
    const input = process.stdin
    if (!input.isTTY) {
      let text = ''
      input.setEncoding('utf8')
      input.on('data', (c) => (text += c))
      input.on('end', () => done(text.split(/\r?\n/)[0] ?? ''))
      return
    }
    process.stdout.write(question)
    let text = ''
    input.setRawMode(true)
    input.resume()
    input.setEncoding('utf8')
    const onKey = (key) => {
      for (const ch of key) {
        if (ch === '\u0003') process.exit(130) // Ctrl+C
        if (ch === '\r' || ch === '\n') {
          input.setRawMode(false)
          input.pause()
          input.off('data', onKey)
          process.stdout.write('\n')
          return done(text)
        }
        if (ch === '\u007f' || ch === '\b') text = text.slice(0, -1)
        else text += ch
      }
    }
    input.on('data', onKey)
  })
}

let list
let summary
if (args.remove) {
  const email = normalEmail(args.remove)
  if (!known.some((a) => a.email === email)) stop(`No account for ${email} in ${file}.`)
  list = removeAccount(known, email)
  summary = `Removed ${email}.`
} else {
  const email = normalEmail(args.email ?? '')
  const name = (args.name ?? '').trim()
  const branch = (args.branch ?? '').trim()
  const role = args.role
  if (!domainOf(email)) stop('Give a work email: --email name@examplebank.com')
  if (!name || !branch) stop('Give a display name and a branch: --name "A. Johnson" --branch "Ikoyi Branch"')
  if (role !== 'staff' && role !== 'manager') stop('--role is staff or manager.')
  if (domains.length && !domainAllowed(email, domains)) stop(`${domainOf(email)} is not one of the allowed domains (${domains.join(', ')}).`)
  let password
  if (args.generate) password = generatePassword()
  else {
    password = await askHidden(`Password for ${email} (at least ${MIN_PASSWORD} characters): `)
    if (process.stdin.isTTY && (await askHidden('Again, to check: ')) !== password) stop('The two passwords differ. Nothing was changed.')
  }
  if (password.length < MIN_PASSWORD || password.length > MAX_PASSWORD) stop(`The password must be ${MIN_PASSWORD} to ${MAX_PASSWORD} characters. Nothing was changed.`)
  const replacing = known.some((a) => a.email === email)
  list = upsertAccount(known, { email, name, branch, role, password: await hashPassword(password) })
  summary = `${replacing ? 'Updated' : 'Added'} ${name} <${email}>, ${role}, ${branch}.`
  if (args.generate) summary += `\n  Their password (shown once; give it to them privately): ${password}`
}

writeFileSync(file, `${JSON.stringify(list, null, 2)}\n`)
console.log(`\n  ${summary}`)
console.log(`  ${list.length} account${list.length === 1 ? '' : 's'} on file in ${file}.`)
console.log('\n  Set STAFF_ACCOUNTS to this one line (Vercel → Settings → Environment Variables, then redeploy;')
console.log('  or apps/staff-app/.env.local on this machine, then restart the dev server):\n')
console.log(JSON.stringify(list))
console.log('')
