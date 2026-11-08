// Where the institution's forms are kept: each one Assisa set up from an upload, as a draft until a
// staff member publishes it. A published form never changes, so requests filled in on it always
// find exactly the form they started with; it can be retired (no new requests) but not removed.
// The uploaded file itself is never kept.
//
// In Upstash Redis when it is connected (the same settings as counters.ts), otherwise in this
// server's memory (lost on restart). Keys:
//   assisa:forms:<id>     the form and what Assisa noted when reading it, as JSON
//   assisa:forms:index    sorted set of form ids, by when they were uploaded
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
  /** The files read (names and sizes only). */
  files: { name: string; bytes: number }[]
}

export type FormStore = {
  readonly kind: 'shared' | 'memory'
  list(): Promise<FormRecord[]>
  get(id: string): Promise<FormRecord | undefined>
  put(record: FormRecord): Promise<void>
  /** A draft only. */
  remove(id: string): Promise<void>
}

const PREFIX = 'assisa:forms'
export const formKey = (id: string) => `${PREFIX}:${id}`
export const FORMS_INDEX = `${PREFIX}:index`
const MAX_FORMS = 200

export function memoryFormStore(): FormStore {
  const forms = new Map<string, FormRecord>()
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
    },
  }
}

export function upstashFormStore(url: string, token: string): FormStore {
  const base = url.replace(/\/$/, '')
  const call = async (commands: string[][], path: 'pipeline' | 'multi-exec' = 'pipeline') => {
    const response = await fetch(`${base}/${path}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(commands),
      signal: AbortSignal.timeout(5000),
    })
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
        ],
        'multi-exec',
      )
    },
  }
}

export function formStoreFromEnv(env: Record<string, string | undefined>): FormStore {
  const upstash = upstashFromEnv(env)
  return upstash ? upstashFormStore(upstash.url, upstash.token) : memoryFormStore()
}
