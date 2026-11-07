// What one "Try the demo" conversation costs in OpenAI services: listening (gpt-transcribe),
// understanding (gpt-5.4-mini) and speaking (gpt-realtime-2.1-mini, or the old speech model).
//
// After each paid call for a guest, the server reads the usage OpenAI reported (tokens, or seconds
// of audio), prices it with prices.ts, and adds it to that demo's running total. The demo is known
// by the same random id its step counts use (made in the browser for that one demo, sent as
// X-Assisa-Demo). Only numbers are kept: dollars and call counts per service, when the demo began,
// and whether it reached "Done". Never what was said, the audio, an address or a name.
//
// Kept where the feedback is (Upstash when connected, else memory):
//   - all-time totals: conversations, dollars and calls per service, calls with no usage report;
//   - the last 200 conversations, each one's totals, for the average, median and highest.
// Practice mode (VOICE_MOCK=1) spends nothing: its stand-in services report made-up usage, kept
// apart from the real numbers and shown as practice data.

import { upstashFromEnv } from './counters.ts'
import type { Space } from './demoStats.ts'
import { PRICES_CHECKED, PRICES_SOURCE, priceOf } from './prices.ts'

export const SERVICES = ['listening', 'understanding', 'speaking'] as const
export type CostService = (typeof SERVICES)[number]

/** What one call used, as OpenAI reports it (tokens), or the audio's length in seconds. */
export type Usage = {
  model: string
  textIn?: number
  textCachedIn?: number
  textOut?: number
  audioIn?: number
  audioCachedIn?: number
  audioOut?: number
  seconds?: number
}

const TOKEN_FIELDS = ['textIn', 'textCachedIn', 'textOut', 'audioIn', 'audioCachedIn', 'audioOut'] as const

/** What a call cost in US dollars, or undefined if its model (or one of its kinds of token) has
 *  no price in the table: unknown is never counted as free. */
export function costOf(usage: Usage): number | undefined {
  const price = priceOf(usage.model)
  if (!price) return undefined
  let dollars = 0
  for (const field of TOKEN_FIELDS) {
    const n = usage[field] ?? 0
    if (!n) continue
    const rate = price[field]
    if (rate === undefined) return undefined
    dollars += (n * rate) / 1_000_000
  }
  if (usage.seconds) {
    if (price.perMinute === undefined) return undefined
    dollars += (usage.seconds / 60) * price.perMinute
  }
  return dollars
}

const count = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : 0)

/** Listening. The response's `usage` is either `{ type: 'duration', seconds }` or `{ type: 'tokens',
 *  input_tokens, input_token_details: { audio_tokens, text_tokens }, output_tokens }`. A model priced
 *  by the minute is priced by the audio's length (OpenAI's seconds, or the audio we sent). */
export function usageFromTranscription(model: string, usage: unknown, audioSeconds: number): Usage {
  const u = (usage ?? {}) as { type?: string; seconds?: number; input_tokens?: number; output_tokens?: number; input_token_details?: { audio_tokens?: number; text_tokens?: number } }
  if (priceOf(model)?.perMinute !== undefined || u.type === 'duration' || u.input_tokens === undefined) {
    return { model, seconds: count(u.seconds) || count(audioSeconds) }
  }
  const audio = count(u.input_token_details?.audio_tokens)
  return { model, audioIn: audio, textIn: u.input_token_details ? count(u.input_token_details.text_tokens) : count(u.input_tokens), textOut: count(u.output_tokens) }
}

/** Understanding (the Responses API): `usage.input_tokens` (of which `input_tokens_details.cached_tokens`
 *  were cached) and `usage.output_tokens` (reasoning included). */
export function usageFromResponses(model: string, usage: unknown): Usage | undefined {
  const u = usage as { input_tokens?: number; output_tokens?: number; input_tokens_details?: { cached_tokens?: number } } | undefined
  if (!u || (u.input_tokens === undefined && u.output_tokens === undefined)) return undefined
  const cached = count(u.input_tokens_details?.cached_tokens)
  return { model, textIn: Math.max(0, count(u.input_tokens) - cached), textCachedIn: cached, textOut: count(u.output_tokens) }
}

/** Speaking (the realtime voice): `response.usage` in its `response.done` event, with text and audio
 *  tokens apart, in and out (`input_token_details.cached_tokens_details` are the cached ones). */
export function usageFromRealtime(model: string, usage: unknown): Usage | undefined {
  type Details = { text_tokens?: number; audio_tokens?: number; cached_tokens?: number; cached_tokens_details?: { text_tokens?: number; audio_tokens?: number } }
  const u = usage as { input_tokens?: number; output_tokens?: number; input_token_details?: Details; output_token_details?: Details } | undefined
  if (!u || (u.input_tokens === undefined && u.output_tokens === undefined)) return undefined
  const into = u.input_token_details
  const out = u.output_token_details
  const cachedText = count(into?.cached_tokens_details?.text_tokens)
  const cachedAudio = count(into?.cached_tokens_details?.audio_tokens)
  return {
    model,
    textIn: into ? Math.max(0, count(into.text_tokens) - cachedText) : count(u.input_tokens),
    textCachedIn: cachedText,
    audioIn: into ? Math.max(0, count(into.audio_tokens) - cachedAudio) : 0,
    audioCachedIn: cachedAudio,
    textOut: out ? count(out.text_tokens) : 0,
    audioOut: out ? count(out.audio_tokens) : count(u.output_tokens),
  }
}

/** The old speech model reports no usage: estimated from the audio it made (24 kHz, 16-bit mono)
 *  and the line's length (about 4 characters a token). */
export const usageFromSpeechAudio = (model: string, pcmBytes: number, text: string): Usage => ({ model, seconds: pcmBytes / 48_000, textIn: Math.ceil(text.length / 4) })

// ── Practice mode: plausible made-up usage, so the whole path can be seen working for free ──

const tokensOf = (chars: number) => Math.ceil(chars / 4)
/** Practice listening: the length of the audio the browser really sent. */
export const practiceListening = (model: string, audioSeconds: number): Usage => ({ model, seconds: audioSeconds })
/** Practice understanding: the request's own size in tokens, and a typical answer. */
export const practiceUnderstanding = (model: string, requestChars: number): Usage => ({ model, textIn: tokensOf(requestChars), textOut: 140 })
/** Practice speaking: the instructions and line in, and about 20 audio tokens a second of speech
 *  (at about 15 characters a second) out. */
export const practiceSpeaking = (model: string, text: string, instructionChars: number): Usage => ({
  model,
  textIn: tokensOf(instructionChars + text.length),
  textOut: tokensOf(text.length),
  audioOut: Math.round((text.length / 15) * 20),
})

// ── Where the numbers are kept ──

/** One conversation's totals. Dollars are kept in millionths of a dollar (whole numbers). */
export type ConversationCost = {
  at: number
  micro: Record<CostService, number>
  calls: Record<CostService, number>
  /** Calls with no usage report, or a model not in the price table: not in the dollars. */
  unpriced: number
  done: boolean
}
export type CostTotals = { conversations: number; micro: Record<CostService, number>; calls: Record<CostService, number>; unpriced: number }
export type CostSummary = { practice: boolean; totals: CostTotals; recent: ConversationCost[] }

export type CostStore = {
  /** Add one call's cost (undefined: not priced) to a demo's totals and to the all-time totals. */
  add(space: Space, practice: boolean, demo: string, service: CostService, dollars: number | undefined, now?: number): Promise<void>
  /** The demo reached "Done": a full conversation. */
  finished(space: Space, practice: boolean, demo: string): Promise<void>
  summary(space: Space, practice: boolean): Promise<CostSummary>
}

export const SAMPLE = 200 // conversations kept for the average, median and highest
const KEEP_S = 400 * 24 * 60 * 60

/** A demo id as the browser makes it (random: nothing personal). */
export const validDemo = (demo: unknown): demo is string => typeof demo === 'string' && /^[a-z0-9-]{8,40}$/i.test(demo)

const zero = (): Record<CostService, number> => ({ listening: 0, understanding: 0, speaking: 0 })
const base = (space: Space, practice: boolean) => `assisa:${space}${practice ? '-practice' : ''}:cost`
const toMicro = (dollars: number) => Math.max(0, Math.round(dollars * 1_000_000))

/** A conversation or the totals from their stored fields (field → number as text). */
function fromFields(f: Record<string, string | number | undefined>) {
  const n = (k: string) => Number(f[k]) || 0
  const micro = zero()
  const calls = zero()
  for (const s of SERVICES) {
    micro[s] = n(s)
    calls[s] = n(`n:${s}`)
  }
  return { micro, calls, unpriced: n('unpriced'), at: n('at'), done: n('done') > 0, conversations: n('conversations') }
}

/** The fields one call adds: its dollars (or one more unpriced call) and one more call. */
const increments = (service: CostService, dollars: number | undefined): [string, number][] => [
  dollars === undefined ? ['unpriced', 1] : [service, toMicro(dollars)],
  [`n:${service}`, 1],
]

/** Kept in this server's memory (lost on restart). */
export function memoryCostStore(): CostStore {
  const hashes = new Map<string, Record<string, number>>()
  const recent = new Map<string, { id: string; at: number }[]>()
  const hash = (key: string) => {
    let h = hashes.get(key)
    if (!h) hashes.set(key, (h = {}))
    return h
  }
  return {
    async add(space, practice, demo, service, dollars, now = Date.now()) {
      if (!validDemo(demo)) return
      const b = base(space, practice)
      const one = hash(`${b}:demo:${demo}`)
      const all = hash(`${b}:all`)
      for (const [k, v] of increments(service, dollars)) {
        one[k] = (one[k] ?? 0) + v
        all[k] = (all[k] ?? 0) + v
      }
      one.calls = (one.calls ?? 0) + 1
      if (one.calls === 1) {
        one.at = now
        all.conversations = (all.conversations ?? 0) + 1
        const list = [{ id: demo, at: now }, ...(recent.get(b) ?? [])]
        for (const gone of list.splice(SAMPLE)) hashes.delete(`${b}:demo:${gone.id}`)
        recent.set(b, list)
      }
    },
    async finished(space, practice, demo) {
      if (validDemo(demo)) hash(`${base(space, practice)}:demo:${demo}`).done = 1
    },
    async summary(space, practice) {
      const b = base(space, practice)
      const t = fromFields(hashes.get(`${b}:all`) ?? {})
      return {
        practice,
        totals: { conversations: t.conversations, micro: t.micro, calls: t.calls, unpriced: t.unpriced },
        recent: (recent.get(b) ?? []).map(({ id }) => {
          const c = fromFields(hashes.get(`${b}:demo:${id}`) ?? {})
          return { at: c.at, micro: c.micro, calls: c.calls, unpriced: c.unpriced, done: c.done }
        }),
      }
    },
  }
}

/** Upstash's HGETALL answer ([field, value, field, value…]) as an object. */
const pairs = (flat: unknown): Record<string, string> => {
  const out: Record<string, string> = {}
  if (Array.isArray(flat)) for (let i = 0; i + 1 < flat.length; i += 2) out[String(flat[i])] = String(flat[i + 1])
  else if (flat && typeof flat === 'object') Object.assign(out, flat)
  return out
}

/** Kept in Upstash Redis; if it can't be reached, in memory (and said so in the log). */
export function upstashCostStore(url: string, token: string, fallback: CostStore = memoryCostStore()): CostStore {
  const call = async (commands: string[][]) => {
    const response = await fetch(`${url.replace(/\/$/, '')}/pipeline`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(commands),
      signal: AbortSignal.timeout(4000),
    })
    if (!response.ok) throw new Error(`status ${response.status}`)
    const out = (await response.json()) as { result?: unknown; error?: string }[]
    const failed = out.find((o) => o.error)
    if (failed) throw new Error(failed.error)
    return out
  }
  const trouble = (what: string, e: unknown) => console.warn(`[costs] Upstash unavailable for ${what}, using memory: ${e instanceof Error ? e.message : String(e)}`)
  return {
    async add(space, practice, demo, service, dollars, now = Date.now()) {
      if (!validDemo(demo)) return
      const b = base(space, practice)
      const one = `${b}:demo:${demo}`
      const all = `${b}:all`
      const recent = `${b}:recent`
      const adds = increments(service, dollars)
      try {
        const out = await call([
          ['HINCRBY', one, 'calls', '1'],
          ...adds.flatMap(([k, v]) => [
            ['HINCRBY', one, k, String(v)],
            ['HINCRBY', all, k, String(v)],
          ]),
          ['HSETNX', one, 'at', String(now)],
          ['EXPIRE', one, String(KEEP_S)],
          ['ZADD', recent, 'NX', String(now), demo],
          ['ZREMRANGEBYRANK', recent, '0', String(-SAMPLE - 1)], // past the sample: the oldest go
          ['EXPIRE', recent, String(KEEP_S)],
          ['EXPIRE', all, String(KEEP_S * 10)],
        ])
        // This demo's first paid call: one more conversation.
        if (Number(out[0]?.result) === 1) await call([['HINCRBY', all, 'conversations', '1']])
      } catch (e) {
        trouble('saving', e)
        await fallback.add(space, practice, demo, service, dollars, now)
      }
    },
    async finished(space, practice, demo) {
      if (!validDemo(demo)) return
      const one = `${base(space, practice)}:demo:${demo}`
      try {
        await call([
          ['HSET', one, 'done', '1'],
          ['EXPIRE', one, String(KEEP_S)],
        ])
      } catch (e) {
        trouble('saving', e)
        await fallback.finished(space, practice, demo)
      }
    },
    async summary(space, practice) {
      const b = base(space, practice)
      try {
        const [ids, all] = await call([
          ['ZRANGE', `${b}:recent`, '0', String(SAMPLE - 1), 'REV'],
          ['HGETALL', `${b}:all`],
        ])
        const list = Array.isArray(ids?.result) ? (ids.result as unknown[]).map(String).filter(validDemo) : []
        const each = list.length ? await call(list.map((id) => ['HGETALL', `${b}:demo:${id}`])) : []
        const t = fromFields(pairs(all?.result))
        return {
          practice,
          totals: { conversations: t.conversations, micro: t.micro, calls: t.calls, unpriced: t.unpriced },
          recent: each.map((row) => {
            const c = fromFields(pairs(row.result))
            return { at: c.at, micro: c.micro, calls: c.calls, unpriced: c.unpriced, done: c.done }
          }),
        }
      } catch (e) {
        trouble('reading', e)
        return fallback.summary(space, practice)
      }
    },
  }
}

/** For one guest call: something to hand what it used, which prices it and adds it to the demo's
 *  totals (never holding up the answer). Undefined when the call isn't from a demo with a valid id. */
export function costNoter(store: CostStore, space: Space, practice: boolean, demo: unknown, service: CostService): ((usage: Usage | undefined) => void) | undefined {
  if (!validDemo(demo)) return undefined
  return (usage) => void store.add(space, practice, demo, service, usage ? costOf(usage) : undefined).catch(() => {})
}

/** Upstash when it is set up, otherwise memory. */
export function costStoreFromEnv(env: Record<string, string | undefined>): CostStore {
  const upstash = upstashFromEnv(env)
  return upstash ? upstashCostStore(upstash.url, upstash.token) : memoryCostStore()
}

// ── What the dashboard shows ──

const dollarsOf = (c: { micro: Record<CostService, number> }) => SERVICES.reduce((n, s) => n + c.micro[s], 0) / 1_000_000

export function median(values: number[]) {
  if (!values.length) return 0
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

export type CostReport = {
  practice: boolean
  checked: string
  source: string
  /** Which conversations the average, median and highest are of: full demos (reached Done), every
   *  conversation (no full demo yet), or none measured. */
  basis: 'full' | 'all' | 'none'
  /** How many conversations those numbers are of. */
  measured: number
  /** Of the conversations kept (the last 200): how many reached Done, how many stopped early. */
  full: number
  early: number
  /** The early ones' average, for comparison. */
  earlyAverage: number
  average: number
  median: number
  highest: number
  /** The average per conversation, by service (adds up to `average`). */
  split: Record<CostService, number>
  /** Calls per conversation, on average, by service. */
  callsPer: Record<CostService, number>
  /** All time: conversations, dollars, and the average cost of one call by service. */
  allTime: { conversations: number; dollars: number; perCall: Record<CostService, number | undefined> }
  /** Calls with no usage report, or no price: not in the dollars. */
  unpriced: number
  /** The guests' daily cap (paid calls a day, all guests together), or undefined when caps are off,
   *  and what it could cost a day. */
  cap: { limit: number | undefined; most: number | undefined; costliest: CostService | undefined; asMeasured: number | undefined; demosPerDay: number | undefined }
  /** The latest conversations, newest first (up to 30), for the chart. */
  latest: { at: number; split: Record<CostService, number>; done: boolean }[]
}

/** The numbers for the dashboard. `dailyLimit` is the guests' daily cap (undefined: caps off). */
export function costReport(summary: CostSummary, dailyLimit: number | undefined): CostReport {
  const full = summary.recent.filter((c) => c.done)
  const early = summary.recent.filter((c) => !c.done)
  const basis = full.length ? 'full' : summary.recent.length ? 'all' : 'none'
  const group = basis === 'full' ? full : summary.recent
  const totals = group.map(dollarsOf)
  const avg = (list: ConversationCost[], get: (c: ConversationCost) => number) => (list.length ? list.reduce((n, c) => n + get(c), 0) / list.length : 0)
  const split = zero()
  const callsPer = zero()
  for (const s of SERVICES) {
    split[s] = avg(group, (c) => c.micro[s] / 1_000_000)
    callsPer[s] = avg(group, (c) => c.calls[s])
  }
  const t = summary.totals
  const perCall = Object.fromEntries(SERVICES.map((s) => [s, t.calls[s] ? t.micro[s] / 1_000_000 / t.calls[s] : undefined])) as Record<CostService, number | undefined>
  const allCalls = SERVICES.reduce((n, s) => n + t.calls[s], 0)
  const allDollars = dollarsOf(t)
  // The most a day under the cap: every capped call priced like the costliest kind of call measured.
  const costliest = SERVICES.filter((s) => perCall[s] !== undefined).sort((a, b) => (perCall[b] ?? 0) - (perCall[a] ?? 0))[0]
  const callsPerDemo = SERVICES.reduce((n, s) => n + callsPer[s], 0)
  const average = totals.length ? totals.reduce((a, b) => a + b, 0) / totals.length : 0
  return {
    practice: summary.practice,
    checked: PRICES_CHECKED,
    source: PRICES_SOURCE,
    basis,
    measured: group.length,
    full: full.length,
    early: early.length,
    earlyAverage: early.length ? early.map(dollarsOf).reduce((a, b) => a + b, 0) / early.length : 0,
    average,
    median: median(totals),
    highest: totals.length ? Math.max(...totals) : 0,
    split,
    callsPer,
    allTime: { conversations: t.conversations, dollars: allDollars, perCall },
    unpriced: t.unpriced,
    cap: {
      limit: dailyLimit,
      most: dailyLimit !== undefined && costliest ? dailyLimit * (perCall[costliest] ?? 0) : undefined,
      costliest,
      asMeasured: dailyLimit !== undefined && allCalls ? (dailyLimit * allDollars) / allCalls : undefined,
      demosPerDay: dailyLimit !== undefined && callsPerDemo ? Math.floor(dailyLimit / callsPerDemo) : undefined,
    },
    latest: summary.recent.slice(0, 30).map((c) => ({ at: c.at, split: Object.fromEntries(SERVICES.map((s) => [s, c.micro[s] / 1_000_000])) as Record<CostService, number>, done: c.done })),
  }
}
