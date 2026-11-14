// Where the institution's forms are kept: each one Assisa set up from an upload, as a draft until a
// staff member publishes it. A published form never changes, so requests filled in on it always
// find exactly the form they started with; it can be retired (no new requests) but not removed.
// The blank form's pages are kept as images (no one's details are on a blank form), to show the
// customer the bank's real form; nothing else of the upload is kept.
//
// In Upstash Redis when it is connected (the same settings as counters.ts), otherwise in this
// server's memory (lost on restart). Keys:
//   assisa:forms:<id>     the form and what Assisa noted when reading it, as JSON
//   assisa:forms:index    sorted set of form ids, by when they were uploaded
//   assisa:forms:<id>:page:<n>  a page of the real form: its image type and base64 data, as JSON
// Like saved requests, a form is never quietly kept in memory when Upstash can't be reached.

import type { Workflow } from '../src/types.ts'
import type { LeftOut } from '../src/features/forms/normalise.ts'
import { upstashFromEnv } from './counters.ts'

export type FormStatus = 'draft' | 'published' | 'retired'

export type FormRecord = {
  form: Workflow
  status: FormStatus
  /** What was left out of the questions, and why (shown before publishing). */
  left: LeftOut[]
  notes: string[]
  uploadedAt: number
  uploadedBy: { id: string; name: string }
  publishedAt?: number
  publishedBy?: { id: string; name: string }
  retiredAt?: number
  /** What reading the form used: the model, its cost in US dollars if priced, and whether it was practice. */
  reading: { model: string; dollars?: number; practice: boolean }
  /** When the questions were last written in Pidgin (formPidgin.ts), and what it used. None: not yet. */
  pidgin?: { at: number; model: string; dollars?: number; practice: boolean }
  /** The files read (names and sizes only). */
  files: { name: string; bytes: number }[]
}

export type FormStore = {
  readonly kind: 'shared' | 'memory'
  list(): Promise<FormRecord[]>
  get(id: string): Promise<FormRecord | undefined>
  put(record: FormRecord): Promise<void>
  /** A draft only (its pages go too). */
  remove(id: string): Promise<void>
  /** Keep the real form's pages, in order (each saved on its own: they can be large). */
  putPages(id: string, pages: StoredPage[]): Promise<void>
  /** One page, counted from 1. */
  page(id: string, n: number): Promise<StoredPage | undefined>
  /** The reading as it came from the reading service, with the pages' sizes: kept for the draft, so
   *  each box can be put in its place when the browser sends where the lines and boxes are. */
  putReading(id: string, reading: KeptReading): Promise<void>
  reading(id: string): Promise<KeptReading | undefined>
}

export type KeptReading = { raw: unknown; pages: { w: number; h: number }[] }

export type StoredPage = { type: string; data: Buffer }

const PREFIX = 'assisa:forms'
export const formKey = (id: string) => `${PREFIX}:${id}`
export const FORMS_INDEX = `${PREFIX}:index`
export const pageKey = (id: string, n: number) => `${PREFIX}:${id}:page:${n}`
export const readingKey = (id: string) => `${PREFIX}:${id}:reading`
const MAX_PAGES = 12
const MAX_FORMS = 200

export function memoryFormStore(): FormStore {
  const forms = new Map<string, FormRecord>()
  const pages = new Map<string, StoredPage[]>()
  const readings = new Map<string, KeptReading>()
  const copy = <T>(v: T): T => structuredClone(v)
  return {
    kind: 'memory',
    async list() {
      return [...forms.values()].sort((a, b) => b.uploadedAt - a.uploadedAt).slice(0, MAX_FORMS).map(copy)
    },
    async get(id) {
      const f = forms.get(id)
      return f && copy(f)
    },
    async put(record) {
      forms.set(record.form.id, copy(record))
    },
    async remove(id) {
      forms.delete(id)
      pages.delete(id)
      readings.delete(id)
    },
    async putPages(id, list) {
      pages.set(id, list.slice(0, MAX_PAGES).map((p) => ({ type: p.type, data: Buffer.from(p.data) })))
    },
    async page(id, n) {
      const p = pages.get(id)?.[n - 1]
      return p && { type: p.type, data: Buffer.from(p.data) }
    },
    async putReading(id, reading) {
      readings.set(id, copy(reading))
    },
    async reading(id) {
      const r = readings.get(id)
      return r && copy(r)
    },
  }
}

export function upstashFormStore(url: string, token: string): FormStore {
  const base = url.replace(/\/$/, '')
  const call = async (commands: string[][], path: 'pipeline' | 'multi-exec' = 'pipeline') => {
    const send = () =>
      fetch(`${base}/${path}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(commands),
        signal: AbortSignal.timeout(8000),
      })
    // A slow connection can miss once (the first answer can take seconds): try again before giving up.
    const response = await send().catch(() => send())
    if (!response.ok) throw new Error(`Upstash status ${response.status}`)
    const out = (await response.json()) as { result?: unknown; error?: string }[]
    const failed = Array.isArray(out) ? out.find((o) => o?.error) : { error: 'unexpected reply' }
    if (failed) throw new Error(`Upstash: ${failed.error}`)
    return out.map((o) => o.result)
  }
  const parse = (raw: unknown): FormRecord | undefined => {
    if (typeof raw !== 'string') return undefined
    try {
      const r = JSON.parse(raw) as FormRecord
      return r && typeof r.form?.id === 'string' ? r : undefined
    } catch {
      return undefined
    }
  }
  return {
    kind: 'shared',
    async list() {
      const [ids] = await call([['ZRANGE', FORMS_INDEX, '0', String(MAX_FORMS - 1), 'REV']])
      if (!Array.isArray(ids) || !ids.length) return []
      const [rows] = await call([['MGET', ...ids.map((id) => formKey(String(id)))]])
      return (Array.isArray(rows) ? rows : []).map(parse).filter((r): r is FormRecord => !!r)
    },
    async get(id) {
      const [row] = await call([['GET', formKey(id)]])
      return parse(row)
    },
    async put(record) {
      await call(
        [
          ['SET', formKey(record.form.id), JSON.stringify(record)],
          ['ZADD', FORMS_INDEX, String(record.uploadedAt), record.form.id],
        ],
        'multi-exec',
      )
    },
    async remove(id) {
      await call(
        [
          ['DEL', formKey(id)],
          ['ZREM', FORMS_INDEX, id],
          ['DEL', readingKey(id)],
          ...Array.from({ length: MAX_PAGES }, (_, i) => ['DEL', pageKey(id, i + 1)]),
        ],
        'multi-exec',
      )
    },
    async putPages(id, list) {
      // One call per page, so no single call grows too large for Upstash.
      for (const [i, p] of list.slice(0, MAX_PAGES).entries()) {
        await call([['SET', pageKey(id, i + 1), JSON.stringify({ type: p.type, data: p.data.toString('base64') })]])
      }
    },
    async page(id, n) {
      const [row] = await call([['GET', pageKey(id, n)]])
      if (typeof row !== 'string') return undefined
      try {
        const p = JSON.parse(row) as { type?: unknown; data?: unknown }
        return typeof p.type === 'string' && typeof p.data === 'string' ? { type: p.type, data: Buffer.from(p.data, 'base64') } : undefined
      } catch {
        return undefined
      }
    },
    async putReading(id, reading) {
      // Only needed while the draft is being set up: kept a day.
      await call([['SET', readingKey(id), JSON.stringify(reading), 'EX', '86400']])
    },
    async reading(id) {
      const [row] = await call([['GET', readingKey(id)]])
      if (typeof row !== 'string') return undefined
      try {
        const r = JSON.parse(row) as KeptReading
        return r && Array.isArray(r.pages) ? r : undefined
      } catch {
        return undefined
      }
    },
  }
}

export function formStoreFromEnv(env: Record<string, string | undefined>): FormStore {
  const upstash = upstashFromEnv(env)
  return upstash ? upstashFormStore(upstash.url, upstash.token) : memoryFormStore()
}
