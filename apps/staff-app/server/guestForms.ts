// A visitor's own form in "Try the demo": the one they uploaded to see their own document filled in
// by talking.
//
// It is never kept with the institution's forms. Those are the bank's, published and shared, and a
// visitor dropping a real document on a public demo page must not add anything to that list, nor be
// able to see what another visitor uploaded. Each form read here belongs to one visitor code (an
// HMAC of the IP address, as guestLimits.ts does), is kept in memory only, and is dropped when it is
// last looked at: a restart clears them all, and nothing is written to Upstash or anywhere else.
//
//   POST /api/demo/form/read  { files: [{ name, type, data (base64) }] } → 201 { form }
//   GET  /api/demo/form/:id/pages/:n                                    → the page image
//
// Who may use it: anyone trying the demo — that is the point — but a visitor may have one form read
// per day (the reading is a paid OpenAI call), all visitors together are capped too, only one form
// may be held at a time for each visitor, and the file must be a PDF, a Word document or a photo.

import { randomBytes } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Workflow } from '../src/types.ts'
import { MAX_UPLOAD, readForm, uploadsFrom } from './formReader.ts'
import { visitorKey } from './guestLimits.ts'
import { json, readBody, visitorOf } from './http.ts'
import type { StoredPage } from './formStore.ts'

export const ROUTE = /^\/api\/demo\/form(?:\/read|\/([^/]+)\/pages\/(\d{1,2}))?\/?$/
export const isDemoFormPath = (url: string) => ROUTE.test(url)

/** Forms read for visitors in a day: the running cost of a public upload box, held down. */
export const READS_PER_DAY = 25
/** The owner tests this box many times a day; still counted, because every reading is paid. */
export const READS_PER_OWNER = 20
/** A visitor may have one form read a day. Reading is paid, and one is enough to try it out. */
export const READS_PER_VISITOR = 1

export type GuestForm = {
  form: Workflow
  /** Who uploaded it: never shown, only used to keep one visitor out of another's form. */
  owner: string
  at: number
  left: { label: string }[]
  pages: StoredPage[]
}

/** In memory only, and never for longer than a visit plus a day of fiddling. */
const KEEP_MS = 24 * 60 * 60 * 1000
const HELD = new Map<string, GuestForm>()

/** Drop a form once it is old; the map stays small however many visitors come. */
function sweep(now = Date.now()) {
  for (const [id, g] of HELD) if (now - g.at > KEEP_MS) HELD.delete(id)
}

/** For tests: start with nothing held. */
export function resetGuestForms() {
  HELD.clear()
  SEEN.clear()
}

/** How many forms this visitor is holding now (they may try again the next day). */
const heldBy = (owner: string) => [...HELD.values()].filter((g) => g.owner === owner).length

/** Six or more digits in a row is a number somebody wrote (an account, a BVN, a phone), never a word
 *  printed on a blank form. Each is turned into zeros of the same length: kept, not deleted, so the
 *  browser's reading still drops or keeps each box exactly as this server did (normalise.ts leaves
 *  out a box whose label has such a run, and the keys come from letters only). */
const noNumbers = (v: unknown) => String(typeof v === 'string' ? v : '').replace(/\d{6,}/g, (run) => '0'.repeat(run.length))

const plain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const box = (v: unknown) => (plain(v) ? { x: v.x, y: v.y, w: v.w, h: v.h } : null)

/** The reading as the browser needs it to place each answer, and nothing more. The reader is asked
 *  for the blank form, but nothing guarantees it never copies something that was written on one, so
 *  this is not trusted to be blank: only what placement reads is kept (each box's printed words, kind,
 *  options, where it is), with every long number zeroed. Not kept: the form's name, what was read
 *  well or badly, and the questions, which the browser has no use for (the form is already there). */
export function blankReading(raw: unknown): unknown {
  if (!plain(raw)) return null
  const sections = (Array.isArray(raw.sections) ? raw.sections : []).filter(plain).map((s) => ({
    title: noNumbers(s.title),
    fields: (Array.isArray(s.fields) ? s.fields : []).filter(plain).map((f) => ({
      label: noNumbers(f.label),
      printed_text: noNumbers(f.printed_text),
      kind: f.kind,
      who_fills: f.who_fills,
      sensitive: f.sensitive,
      options: (Array.isArray(f.options) ? f.options : []).map((o) => noNumbers(String(o))),
      only_if: plain(f.only_if) ? { box: noNumbers(f.only_if.box), answer: noNumbers(f.only_if.answer) } : null,
      page: f.page,
      box: box(f.box),
      option_boxes: (Array.isArray(f.option_boxes) ? f.option_boxes : []).filter(plain).map((o) => ({ option: noNumbers(o.option), ...box(o) })),
    })),
  }))
  return { sections }
}

export type GuestFormsDeps = {
  key?: string
  model: string
  mock: boolean
  counters: { add(key: string, ttlSeconds: number): Promise<number>; addSure?(key: string, ttlSeconds: number): Promise<number> }
  /** All guests together, a day: the same cap the paid services share (GUEST_DAILY_LIMIT). */
  dailyLimit: number
  /** The request carries the owner's sign-in cookie (statsKey.ts ownerByCookie): the visitor limits do not apply. */
  isOwner?: boolean
}

/** One page of a visitor's own form, for the public demo-forms route to serve. Only the visitor who
 *  uploaded it: anyone else gets undefined, which the route turns into a plain 404. */
export function guestFormPage(owner: string, id: string, n: number) {
  sweep()
  const held = HELD.get(id)
  return held && held.owner === owner ? held.pages[n - 1] : undefined
}

/** A visitor's own form, for the form-first screen's lookup (server/formFirst.ts). Only the visitor
 *  who uploaded it: anyone else gets undefined, which the route turns into a plain 404. */
export function guestForm(owner: string, id: string): Workflow | undefined {
  sweep()
  const held = HELD.get(id)
  return held && held.owner === owner ? held.form : undefined
}

/** Whether a form id was read for a visitor (it was held here, even if it has since been swept). Such
 *  a form is a visitor's document: its pages are never cached by a proxy, unlike a published blank
 *  form's, and it is never served from the published list. */
const SEEN = new Set<string>()
export const wasGuestForm = (id: string) => SEEN.has(id)

export async function handleGuestForm(deps: GuestFormsDeps, req: IncomingMessage, res: ServerResponse, url: string): Promise<void> {
  const route = url.match(ROUTE)
  if (!route) return json(res, 404, { error: 'Not found' })
  const method = req.method ?? 'GET'
  const owner = visitorKey(visitorOf(req))
  sweep()

  // A page of the form the visitor uploaded: only their own.
  if (route[1]) {
    if (method !== 'GET') return json(res, 405, { error: 'GET only' })
    const g = HELD.get(decodeURIComponent(route[1]))
    // Someone else's form is a plain 404: the demo never admits it holds one.
    if (!g || g.owner !== owner) return json(res, 404, { error: 'No such page' })
    const page = g.pages[Number(route[2]) - 1]
    if (!page) return json(res, 404, { error: 'No such page' })
    res.statusCode = 200
    res.setHeader('Content-Type', page.type)
    res.setHeader('Cache-Control', 'private, no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    // A page drawn as SVG (the practice form) may never run anything.
    res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'")
    return void res.end(page.data)
  }

  // Asked up front by the browser, so it need not stop the owner from trying again: nothing but yes or no.
  if (method === 'GET' && !/\/read\/?$/.test(url)) {
    res.setHeader('Cache-Control', 'private, no-store')
    return json(res, 200, { owner: !!deps.isOwner })
  }
  if (method !== 'POST') return json(res, 405, { error: 'POST only' })

  // One at a time for each visitor: the previous one goes, so a visitor can't fill the server by
  // uploading again and again. (The owner's earlier forms are dropped below, when a new one is held.)
  if (!deps.isOwner && heldBy(owner) >= READS_PER_VISITOR) {
    return json(res, 429, {
      error: 'You’ve already tried your own form today. You can have one more read tomorrow. The example forms in the demo work as often as you like.',
      limit: 'visitor',
    })
  }

  // Refused on its stated size before a byte is taken, as the staff upload does: a body over the
  // limit is never read into memory.
  const TOO_BIG = 'The form is too large. Upload a smaller PDF, or photos of the pages.'
  if (Number(req.headers['content-length']) > MAX_UPLOAD) return json(res, 413, { error: TOO_BIG })
  const raw = await readBody(req, MAX_UPLOAD).catch(() => undefined)
  if (raw === undefined) return json(res, 413, { error: TOO_BIG })
  let given: unknown
  try {
    given = JSON.parse(raw.toString('utf8') || 'null')
  } catch {
    return json(res, 400, { error: 'Not valid JSON' })
  }
  const checked = uploadsFrom(given)
  if (!checked.ok) return json(res, checked.status, { error: checked.error })

  // Reading is paid, so it is counted before it is done: once per visitor a day, and the day's
  // running total for everyone (shared with the other paid services).
  const day = new Date().toISOString().slice(0, 10)
  if (deps.isOwner) {
    // The owner is counted on their own: a high daily limit, and nothing taken from the visitors' cap.
    // Counted only where every server shares the count (addSure): if it can't be reached, no reading.
    const sure = deps.counters.addSure?.bind(deps.counters) ?? deps.counters.add.bind(deps.counters)
    const mine = await sure(`assisa:demoform:owner:${day}`, 2 * 86_400).catch(() => undefined)
    if (mine === undefined) return json(res, 503, { error: 'Today’s count can’t be checked just now. Please try again in a minute.' })
    if (mine > READS_PER_OWNER) {
      return json(res, 429, { error: `You’ve had ${READS_PER_OWNER} forms read today. Please try again tomorrow.`, limit: 'owner' })
    }
  } else {
    const reads = await deps.counters.add(`assisa:demoform:reads:${day}:${owner}`, 2 * 86_400)
    if (reads > READS_PER_VISITOR) {
      return json(res, 429, {
        error: 'You’ve already tried your own form today. You can have one more read tomorrow. The example forms in the demo work as often as you like.',
        limit: 'visitor',
      })
    }
    const everyone = await deps.counters.add(`assisa:demoform:day:${day}`, 2 * 86_400)
    if (everyone > Math.min(READS_PER_DAY, deps.dailyLimit)) {
      return json(res, 429, {
        error: 'A lot of visitors are trying their own forms today, so this one will have to wait until tomorrow. The example forms still work.',
        limit: 'day',
      })
    }
  }

  // No key: the demo can't read a visitor's own form. That is a fact about the deployment, not
  // something a visitor can act on — the staff console's own message names an env file, which must
  // never reach someone trying the demo. They get a sentence in their own terms, and the example
  // form is still there to try.
  if (!deps.key && !deps.mock) {
    console.info('[forms] demo upload needs OPENAI_API_KEY: refusing, with a visitor-facing line')
    return json(res, 503, { error: 'Reading your own form isn’t switched on in this demo just now. The example form works, and I can still help you with a money problem.' })
  }

  const id = `demo-form-${randomBytes(5).toString('hex')}`
  const read = await readForm({ key: deps.key, model: deps.model, mock: deps.mock, files: checked.files, id })
  if (!read.ok) {
    // Anything else the reader says is a developer's line too: the visitor gets plain words.
    const visitorFacing = /too large|Word document|couldn’t be opened/i.test(read.error)
    return json(res, read.status, { error: visitorFacing ? read.error : 'The form couldn’t be read just now. Please try again, or try the example form.' })
  }
  if (!read.reading.ok) return json(res, 422, { error: 'Assisa couldn’t find the form’s questions.', problems: read.reading.problems })

  const entry: GuestForm = {
    form: read.reading.form,
    owner,
    at: Date.now(),
    left: read.reading.left.map((l) => ({ label: l.label })),
    // The reading's own pages are kept for the visitor, so their form shows beside the conversation.
    // Only what the visitor gave, and only until it is swept.
    pages: read.pages.map((p) => ({ type: p.type, data: p.data })),
  }
  // This visitor's earlier forms go first, so repeated uploads (the owner's) never pile up in memory.
  for (const [heldId, g] of HELD) if (g.owner === owner) HELD.delete(heldId)
  HELD.set(id, entry)
  SEEN.add(id)
  console.info(`[forms] demo form read: ${entry.form.fields.length} details, ${entry.left.length} left out${deps.mock ? ' (practice)' : ''}`)
  // What the visitor needs to fill it in: the questions, and what was deliberately left out. Never
  // the owner code, and never another visitor's form. The reading comes too: the
  // browser finds each box on the real page and places the answers there itself (place.ts), because a
  // serverless function may not remember this form until the next call. Practice mode shows the
  // sample form's own pages, so it says so and nothing is placed.
  return json(res, 201, { form: { ...entry.form, id }, left: entry.left, raw: blankReading(read.raw), practice: deps.mock })
}
