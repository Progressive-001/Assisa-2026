// The institution's forms: a small REST API for the staff console.
//
//   GET    /api/forms               → { forms, storage }  every form, newest first
//   POST   /api/forms/read          { files: [{ name, type, data (base64) }] } → 201 { form }
//                                    Assisa reads the blank form and sets it up, as a draft
//   GET    /api/forms/:id           → { form }
//   PATCH  /api/forms/:id           { edit } → { form }   a draft only: a question's wording (and
//                                    its Pidgin), whether it's needed, removing it, the name, the identity check
//   POST   /api/forms/:id/publish   → { form }   customers can now be helped with it
//   POST   /api/forms/:id/retire    → { form }   no new requests on it (old ones keep it)
//   DELETE /api/forms/:id           → { ok }     a draft only
//   GET    /api/forms/:id/pages/:n  → the image of page n of the real form (counted from 1)
//   POST   /api/forms/:id/layout    { layouts: [{ spots, words } | null, one for each page] } → { form }
//                                    where the lines, boxes and printed words are on each page, found
//                                    in the browser while Assisa read the form: each answer goes in its box
//   POST   /api/forms/:id/pidgin    → { form, added }   a draft only: the questions still without a
//                                    Pidgin wording get one (formPidgin.ts), for customers who choose Pidgin
//
// Who may use it: signed-in staff, as for saved requests (requestsAccess in voiceProxy.ts). Demo
// guests never. Each staff member can have at most READS_PER_DAY forms read a day: reading is paid.
// Writing the Pidgin is paid too, but small: at most PIDGIN_PER_DAY a day.

import { randomBytes } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { layoutFrom } from '../src/features/forms/layout.ts'
import { applyEdit, needsPidgin, normalise, withPidgin } from '../src/features/forms/normalise.ts'
import { costOf, type Usage } from './costs.ts'
import type { Space } from './demoStats.ts'
import type { FormReading, FormUsageStore } from './formUsage.ts'
import type { Counters } from './counters.ts'
import { pidginAsk, writePidgin, type PidginWritten } from './formPidgin.ts'
import type { FormRecord, FormStore } from './formStore.ts'
import { MAX_UPLOAD, readForm, uploadsFrom } from './formReader.ts'
import { visitorKey } from './guestLimits.ts'
import { json, readBody } from './http.ts'
import { KIOSK_ONLY, type Access } from './requests.ts'

export const READS_PER_DAY = 20
export const PIDGIN_PER_DAY = 60
const ROUTE = /^\/api\/forms(?:\/([^/]+)(?:\/(publish|retire|layout|pidgin|pages\/(\d{1,2})))?)?\/?$/
/** Where the lines and boxes are, for every page: a few hundred spots and words a page. */
const MAX_LAYOUTS = 2_000_000

export const isFormsPath = (url: string) => ROUTE.test(url)

export type FormsDeps = {
  store: FormStore
  counters: Counters
  key?: string
  model: string
  mock: boolean
  /** Each reading's tokens and dollars, for the demo dashboard (and where: this computer or live). */
  usage?: FormUsageStore
  space?: Space
}

class BadInput extends Error {
  readonly status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export async function handleForms(deps: FormsDeps, access: Access, req: IncomingMessage, res: ServerResponse, url: string): Promise<void> {
  res.setHeader('Cache-Control', 'no-store')
  const route = url.match(ROUTE)
  if (!route) return json(res, 404, { error: 'Not found' })
  if (access.guest) return json(res, 403, { error: 'The demo doesn’t use the institution’s forms' })
  if (!access.allowed) return json(res, 401, { error: access.needed ?? 'Staff sign-in needed' })
  const actor = access.actor
  if (!actor) return json(res, 401, { error: 'Sign in to the staff console first' })
  const who = { id: actor.id, name: actor.name }
  const id = route[1] ? decodeURIComponent(route[1]) : undefined
  const step = route[2]?.startsWith('pages/') ? 'pages' : route[2]
  const pageNo = Number(route[3])
  const method = req.method ?? 'GET'
  const { store } = deps
  // The kiosk's limited session reads the published forms (to offer them) and their pages; it never
  // uploads, edits, publishes, retires or removes a form, or sees one still being set up.
  const kiosk = access.kiosk !== undefined
  if (kiosk && (method !== 'GET' || (step && step !== 'pages'))) return json(res, 403, { error: KIOSK_ONLY })

  const body = async (limit: number): Promise<unknown> => {
    if (Number(req.headers['content-length']) > limit) throw new BadInput(413, 'The form is too large. Upload a smaller PDF, or photos of the pages.')
    const raw = await readBody(req, limit).catch(() => undefined)
    if (raw === undefined) throw new BadInput(413, 'The form is too large. Upload a smaller PDF, or photos of the pages.')
    try {
      return JSON.parse(raw.toString('utf8') || 'null')
    } catch {
      throw new BadInput(400, 'Not valid JSON')
    }
  }

  try {
    if (!id) {
      if (method !== 'GET') return json(res, 405, { error: 'GET only' })
      const forms = await store.list()
      return json(res, 200, { forms: kiosk ? forms.filter((f) => f.status === 'published') : forms, storage: store.kind })
    }

    if (id === 'read' && !step) {
      if (method !== 'POST') return json(res, 405, { error: 'POST only' })
      const checked = uploadsFrom(await body(MAX_UPLOAD))
      if (!checked.ok) return json(res, checked.status, { error: checked.error })
      // Reading is paid: a few a day for each staff member.
      const day = new Date().toISOString().slice(0, 10)
      const reads = await deps.counters.add(`assisa:forms:reads:${day}:${visitorKey(actor.id)}`, 2 * 86_400)
      if (reads > READS_PER_DAY) return json(res, 429, { error: `You can have ${READS_PER_DAY} forms read a day. Please try again tomorrow.` })
      const formId = `form-${randomBytes(5).toString('hex')}`
      const started = Date.now()
      const read = await readForm({ key: deps.key, model: deps.model, mock: deps.mock, files: checked.files, id: formId })
      // Every reading is counted, a failed one too (it still used what it used).
      const noted = (ok: boolean, name: string, usage: Usage | undefined, why?: string, found?: Pick<FormReading, 'perPage' | 'questions'>) =>
        void deps.usage
          ?.add(deps.space ?? 'demo', {
            at: Date.now(),
            ok,
            name: name.slice(0, 80),
            by: who.name.slice(0, 60),
            pages: read.ok && read.pages.length ? read.pages.length : checked.files.length,
            model: usage?.model ?? deps.model,
            textIn: usage?.textIn ?? 0,
            cachedIn: usage?.textCachedIn ?? 0,
            textOut: usage?.textOut ?? 0,
            dollars: usage ? costOf(usage) : undefined,
            seconds: Math.round((Date.now() - started) / 100) / 10,
            practice: deps.mock,
            ...(why ? { why } : {}),
            ...found,
          })
          .catch(() => {})
      const fileName = (checked.files[0]?.name ?? 'Form').replace(/ page \d+\.jpg$/i, '').replace(/\.(pdf|docx|jpe?g|png|webp)$/i, '')
      if (!read.ok) {
        console.info(`[forms] read failed: ${read.status} ${read.detail?.replace(/\s+/g, ' ').slice(0, 200) ?? ''}`)
        const why = read.detail?.startsWith('incomplete') ? 'Cut short: too long to finish' : read.status === 429 ? 'Too many readings at once' : read.usage ? 'No form in the reply' : 'No reply in time'
        noted(false, fileName, read.usage, why)
        return json(res, read.status, { error: read.error })
      }
      if (!read.reading.ok) {
        noted(false, fileName, read.usage, 'No questions found')
        return json(res, 422, { error: 'Assisa couldn’t find the form’s questions.', problems: read.reading.problems })
      }
      // What was found on each page, so a page the reading skipped shows (a page with no questions).
      const found = read.reading.form
      const pageCount = found.pages?.length ?? 0
      const perPage = pageCount ? Array.from({ length: pageCount }, (_, i) => found.fields.filter((f) => f.place?.page === i + 1).length) : undefined
      noted(true, found.name, read.usage, undefined, { questions: found.fields.length, ...(perPage ? { perPage } : {}) })
      const record: FormRecord = {
        form: read.reading.form,
        status: 'draft',
        left: read.reading.left,
        notes: read.reading.notes,
        uploadedAt: Date.now(),
        uploadedBy: who,
        reading: { model: deps.model, dollars: read.usage ? costOf(read.usage) : undefined, practice: deps.mock },
        files: checked.files.map((f) => ({ name: f.name, bytes: f.data.length })),
      }
      await store.put(record)
      if (read.pages.length && record.form.pages?.length) {
        await store.putPages(formId, read.pages.map((p) => ({ type: p.type, data: p.data })))
        await store.putReading(formId, { raw: read.raw, pages: read.pages.map((p) => ({ w: p.w, h: p.h })) })
      }
      console.info(`[forms] read in ${Date.now() - started} ms: ${record.form.fields.length} details, ${record.left.length} left out${deps.mock ? ' (practice)' : ''}`)
      return json(res, 201, { form: record })
    }

    const record = await store.get(id)
    if (!record || (kiosk && record.status !== 'published')) return json(res, 404, { error: 'No such form' })

    if (step === 'pages') {
      if (method !== 'GET') return json(res, 405, { error: 'GET only' })
      const page = pageNo >= 1 && pageNo <= (record.form.pages?.length ?? 0) ? await store.page(id, pageNo) : undefined
      if (!page) return json(res, 404, { error: 'No such page' })
      res.statusCode = 200
      res.setHeader('Content-Type', page.type)
      // A form's pages never change: the browser may keep them for the session.
      res.setHeader('Cache-Control', 'private, max-age=86400')
      res.setHeader('X-Content-Type-Options', 'nosniff')
      // A page drawn as SVG (the practice form) may never run anything.
      res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'")
      return void res.end(page.data)
    }

    if (step === 'layout') {
      if (method !== 'POST') return json(res, 405, { error: 'POST only' })
      if (record.status !== 'draft') return json(res, 409, { error: 'Only a draft is still being set up' })
      const given = (await body(MAX_LAYOUTS)) as { layouts?: unknown } | null
      const list = Array.isArray(given?.layouts) ? given.layouts : undefined
      const kept = await store.reading(id)
      if (!list || !kept || !record.form.pages?.length || list.length !== kept.pages.length) return json(res, 400, { error: 'One layout for each page of the form' })
      // Practice mode shows the sample form's own pages, not the file chosen: nothing to place.
      if (record.reading.practice) return json(res, 200, { form: record })
      const read = normalise(kept.raw, id, kept.pages.map((p, i) => ({ ...p, layout: layoutFrom(list[i]) })))
      if (!read.ok) return json(res, 200, { form: record })
      // The same reading gives the same questions: only where each one is written changes.
      const places = new Map(read.form.fields.map((f) => [f.key, f.place]))
      const placed: FormRecord = { ...record, form: { ...record.form, fields: record.form.fields.map((f) => (places.get(f.key) ? { ...f, place: places.get(f.key) } : f)) } }
      await store.put(placed)
      return json(res, 200, { form: placed })
    }

    if (step === 'pidgin') {
      if (method !== 'POST') return json(res, 405, { error: 'POST only' })
      if (record.status !== 'draft') return json(res, 409, { error: 'A published form can’t be changed. Upload it again for a new version.' })
      // The questions as kept (never words sent with the request), still without their Pidgin.
      const wanted = record.form.fields.filter(needsPidgin)
      if (!wanted.length) return json(res, 200, { form: record, added: 0 })
      const day = new Date().toISOString().slice(0, 10)
      const tries = await deps.counters.add(`assisa:forms:pidgin:${day}:${visitorKey(actor.id)}`, 2 * 86_400)
      if (tries > PIDGIN_PER_DAY) return json(res, 429, { error: 'The questions have been written in Pidgin many times today. Please try again tomorrow.' })
      const started = Date.now()
      // The name is asked the same way on every form: nothing to write.
      const asks = wanted.filter((f) => f.key !== 'customerName').map(pidginAsk)
      const wrote: PidginWritten = asks.length ? await writePidgin({ key: deps.key, model: deps.model, mock: deps.mock, asks }) : { ok: true, written: {} }
      // Counted with the readings, a failed one too (it still used what it used).
      if (asks.length) {
        void deps.usage
          ?.add(deps.space ?? 'demo', {
            at: Date.now(),
            ok: wrote.ok,
            step: 'pidgin',
            name: record.form.name.slice(0, 80),
            by: who.name.slice(0, 60),
            pages: 0,
            model: wrote.usage?.model ?? deps.model,
            textIn: wrote.usage?.textIn ?? 0,
            cachedIn: wrote.usage?.textCachedIn ?? 0,
            textOut: wrote.usage?.textOut ?? 0,
            dollars: wrote.usage ? costOf(wrote.usage) : undefined,
            seconds: Math.round((Date.now() - started) / 100) / 10,
            practice: deps.mock,
            questions: asks.length,
            ...(wrote.ok ? {} : { why: wrote.status === 429 ? 'Too many at once' : wrote.usage ? 'No Pidgin in the reply' : 'No reply in time' }),
          })
          .catch(() => {})
      }
      if (!wrote.ok) {
        console.info(`[forms] pidgin failed: ${wrote.status} ${wrote.detail?.replace(/\s+/g, ' ').slice(0, 200) ?? ''}`)
        return json(res, wrote.status, { error: wrote.error })
      }
      // The form as it is now: staff may have changed a wording meanwhile, and theirs is kept.
      const now = (await store.get(id)) ?? record
      if (now.status !== 'draft') return json(res, 409, { error: 'A published form can’t be changed. Upload it again for a new version.' })
      const merged = withPidgin(now.form, wrote.written, new Map(wanted.map((f) => [f.key, f.question])))
      const next: FormRecord = { ...now, form: merged.form, pidgin: { at: Date.now(), model: deps.model, dollars: wrote.usage ? costOf(wrote.usage) : undefined, practice: deps.mock } }
      await store.put(next)
      console.info(`[forms] pidgin in ${Date.now() - started} ms: ${merged.added} lines for ${asks.length} questions${deps.mock ? ' (practice)' : ''}`)
      return json(res, 200, { form: next, added: merged.added })
    }

    if (step === 'publish' || step === 'retire') {
      if (method !== 'POST') return json(res, 405, { error: 'POST only' })
      if (step === 'publish') {
        if (record.status !== 'draft') return json(res, 409, { error: 'Only a draft can be published' })
        const published: FormRecord = { ...record, status: 'published', publishedAt: Date.now(), publishedBy: who }
        await store.put(published)
        return json(res, 200, { form: published })
      }
      if (record.status !== 'published') return json(res, 409, { error: 'Only a published form can be retired' })
      const retired: FormRecord = { ...record, status: 'retired', retiredAt: Date.now() }
      await store.put(retired)
      return json(res, 200, { form: retired })
    }

    if (method === 'GET') return json(res, 200, { form: record })
    if (method === 'PATCH') {
      if (record.status !== 'draft') return json(res, 409, { error: 'A published form can’t be changed. Upload it again for a new version.' })
      const given = await body(64 * 1024)
      const edited = applyEdit(record.form, (given as { edit?: unknown } | null)?.edit)
      if (!edited.ok) return json(res, 400, { error: edited.error })
      const next: FormRecord = { ...record, form: edited.form }
      await store.put(next)
      return json(res, 200, { form: next })
    }
    if (method === 'DELETE') {
      if (record.status !== 'draft') return json(res, 409, { error: 'Only a draft can be removed. Retire a published form instead.' })
      await store.remove(id)
      return json(res, 200, { ok: true })
    }
    return json(res, 405, { error: 'GET, PATCH or DELETE only' })
  } catch (e) {
    if (e instanceof BadInput) return json(res, e.status, { error: e.message })
    // Storage can't be reached: say so, so the console keeps what it has and tries again.
    console.error(`[forms] storage: ${e instanceof Error ? e.message : String(e)}`)
    return json(res, 503, { error: 'Forms can’t be reached just now. Please check the internet connection, then try again.' })
  }
}
