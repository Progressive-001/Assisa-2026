import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Plugin } from 'vite'
import { guestAllowed, setCounters, setVisitorSecret, visitorSecretFrom, type GuestService } from './guestLimits.ts'
import { countersFromEnv, memoryCounters, type Counters } from './counters.ts'
import { contactFromEnv, handleContact, type ContactSettings } from './contact.ts'
import { cspSummary, handleCspReport } from './cspReport.ts'
import { handleFeedback, type Feedback } from './feedback.ts'
import { json, readBody, visitorOf } from './http.ts'
import { costNoter, costReport, costStoreFromEnv, memoryCostStore, practiceListening, practiceSpeaking, usageFromRealtime, usageFromSpeechAudio, usageFromTranscription, type CostStore, type Usage } from './costs.ts'
import { demoStats, noteFeedback, noteStep, type Space } from './demoStats.ts'
import { dashboardParts, feedbackCsv, loadingPage, periodStart, statsPage, viewOf } from './statsPage.ts'
import { feedbackStoreFromEnv, memoryFeedbackStore, type FeedbackStore } from './feedbackStore.ts'
import { CANT_CHECK, SESSION_CHECK_CODE, handleStaffAuth, SessionCheckUnavailable, staffAuthFromEnv, staffOf, type StaffAuth } from './staffAuth.ts'
import { kioskKeyOf } from './staffSession.ts'
import { demoActorOf, FIELD_KEYS, handleRequests, isRequestsPath, type Access, type FormKeys, type FormLabels } from './requests.ts'
import { handleForms, isFormsPath } from './forms.ts'
import { findDemoForm, handleDemoForms, isDemoFormsPath } from './demoForms.ts'
import { handleGuestForm, isDemoFormPath } from './guestForms.ts'
import { handleFormFirst, isFormFirstPath } from './formFirst.ts'
import { DEFAULT_FORM_MODEL } from './formReader.ts'
import { formStoreFromEnv, memoryFormStore, type FormStore } from './formStore.ts'
import { formUsageFromEnv, formUsageReport, memoryFormUsage, type FormUsageStore } from './formUsage.ts'
import { checkKioskEvent, MAX_KIOSK_EVENT, noteKioskEvent } from './kioskStats.ts'
import { STAFF, WORKFLOW } from '../src/data/workflow.ts'
import { dutyStoreFromEnv, handleDuty, isDutyPath, markOnDuty, memoryDutyStore, type DutyStore, type Rostered } from './staffDuty.ts'
import { memoryRequestStore, requestStoreFromEnv, type RequestStore } from './requestStore.ts'
import { ownerByCookie, signInPage, statsAccess, statsCookie, warnUrlKey, WRONG_KEY } from './statsKey.ts'
import { handleCases, isCasesPath, type CaseDeps } from './cases.ts'
import { locksFromEnv, memoryLocks, type Locks } from './requestWrites.ts'
import { approvalLimitFrom, STAFF_APPROVAL_LIMIT } from '../src/features/case/approvalLimit.ts'
import { linkKeyFrom, linkSecretFrom, memoryUsedLinks, usedLinksFromEnv, type UsedLinks } from './caseLinks.ts'
import { DEFAULT_UNDERSTAND_MODEL, understandMessage } from './understand.ts'
import { approvedWithGenerated, converseMessage, replyKey } from './converse.ts'
import { DEFAULT_OPENAI_VOICE, OPENAI_TTS_MODEL, openaiVoice } from './voiceProfile.ts'
import { OPENAI_REALTIME_MODEL, REALTIME_VOICES, NotTheLine, RealtimeError, speakRealtime } from './realtimeSpeech.ts'
import { CODECS, decodeToPcm16, encoderFor, type Codec } from '../src/features/voice/codecs.ts'
import { STATES } from '../src/features/assistant/states.ts'
import { isApprovedLine, type FormWords } from '../src/features/privacy/approvedLines.ts'
import { openaiInstructions, PIDGIN_STYLE, STYLES } from '../src/features/voice/instructions.ts'
import { bankPrivacy, DEMO_OFF, guestDemoOpen, ON_DEVICE, privacyFromEnv } from './bankPrivacy.ts'

// The app's voice server: speaking (OpenAI or Google Gemini) and listening (OpenAI).
// API keys stay here, on the server side; the browser only ever calls these endpoints:
//
//   GET  /api/voice/status  → which providers are set up, and whether Gemini's free allowance is resting
//                           (Gemini reads as "not set up" to signed-in staff: see mayUseGemini);
//                           `privacy: { bank }`: Bank Privacy Mode (bankPrivacy.ts), and
//                           `demo: { open }`: whether "Try the demo" may be used here;
//                           `bank: { connected: true }` only when a real bank system is connected
//                           (without it, screens must not say Assisa checked or paid anything)
//   POST /api/tts           { provider, text, style?, voice?, codec? } → audio stream (24 kHz, mono;
//                           16-bit PCM, or smaller for slow connections: see codecs.ts)
//   GET  /api/tts?…         the same for a fixed line (nothing personal), which the CDN may cache
//                           (in Bank Privacy Mode, either way: approved fixed lines only, and
//                           nothing else is said or passed on; see approvedLines.ts)
//   POST /api/stt           WAV audio (16 kHz mono), or μ-law audio on a slow line → { text }
//                           (refused in Bank Privacy Mode: the recording isn't even read)
//   POST /api/understand    { context, text } → { ai } (what the customer's message means; see understand.ts)
//                           (refused in Bank Privacy Mode: no sentence is passed on to a model)
//   /api/requests…          the staff console's saved requests and their history (see requests.ts)
//   /api/cases…             Assisa looks into a complaint, and staff approve or decline (see cases.ts)
//   POST /api/kiosk/event   the branch kiosk's visit counts (no content; see kioskStats.ts)
//   /api/staff/branch, /duty  who is on duty, for the branch kiosk's staff list (see staffDuty.ts)
//
// The same handler runs inside the Vite dev and preview servers (voiceProxy) and, once deployed, as
// one Vercel Function (server/vercel.ts). A pilot needs the same endpoints in the bank-approved
// backend (PRD v1.2 §19), and the bank's approval of the speech service.
//
// Practice mode (VOICE_MOCK=1): no provider is called and no credit is spent. Speech is a soft tone
// and listening returns a fixed sentence, so automated tests exercise the whole path for free.

export type VoiceKeys = {
  openai?: string
  gemini?: string
  /** GEMINI_STAFF_VOICE=on: signed-in staff and the branch kiosk may be given the Gemini voice too.
   *  Unset: only "Try the demo" visitors are; a signed-in session's lines never go to Gemini. */
  geminiForStaff?: boolean
  /** BANK_PRIVACY (bankPrivacy.ts): a signed-in session's listening, understanding and customer
   *  details never leave for an outside service. Unset: on with staff accounts, off without. */
  bankPrivacy?: boolean
  /** GUEST_DEMO (bankPrivacy.ts): "Try the demo" may use the outside services here. Unset: off
   *  in Bank Privacy Mode, on otherwise. */
  guestDemo?: boolean
  mock?: boolean
  understandModel?: string
  /** PRIVATE_REPLIES (converse.ts): in Bank Privacy Mode, a reply in her words from a de-identified
   *  sentence when her fixed lines don't cover it. Unset: on. `off`: her fixed lines only. */
  privateReplies?: boolean
  /** All guests together, per day ("Try the demo"). */
  guestDailyLimit?: number
  /** GUEST_LIMITS=off: no guest caps, for the owner testing the demo on their own machine. */
  guestUnlimited?: boolean
  /** STAFF_PASSCODE: on a public deployment, the staff console needs this before it can use the
   *  paid services, so nobody else can run up the bill through it. Unset: no passcode (local use). */
  staffPasscode?: string
  /** STATS_KEY: lets the owner see the demo's usage and feedback on a deployment (/api/demo/stats?key=…). */
  statsKey?: string
  /** OPENAI_SPEECH=speech: the old speech model (gpt-4o-mini-tts, until 6 January 2027) instead of
   *  the realtime voice. Default: realtime, falling back to the old model if it fails to start. */
  openaiSpeech?: 'realtime' | 'speech'
  /** For tests: a stand-in for OpenAI's realtime service. */
  realtimeUrl?: string
  /** Where the limits are counted: Upstash when connected, else memory (counters.ts). */
  counters?: Counters
  /** What each demo conversation costs (costs.ts): Upstash when connected, else memory. */
  costStore?: CostStore
  /** The contact forms: email them to CONTACT_TO through Resend (contact.ts). */
  contact?: ContactSettings
  /** Where the demo's feedback is kept: Upstash when connected, else memory (feedbackStore.ts). */
  feedbackStore?: FeedbackStore
  /** Staff accounts (STAFF_ACCOUNTS and friends, staffAuth.ts). Set: the console needs a staff
   *  session, and the passcode no longer applies. Unset: demo sign-in, behind the passcode if any. */
  staff?: StaffAuth
  /** Where the staff console's requests are kept: Upstash when connected, else memory (requestStore.ts). */
  requestStore?: RequestStore
  /** Who is on duty today, for the kiosk's staff list: Upstash when connected, else memory (staffDuty.ts). */
  dutyStore?: DutyStore
  /** The key for visitors' one-way codes (VISITOR_SECRET, else the Upstash token; guestLimits.ts). */
  visitorSecret?: string
  /** The institution's forms, read from uploads (formStore.ts): Upstash when connected, else memory. */
  formStore?: FormStore
  /** What reading uploaded forms uses, for the demo dashboard (formUsage.ts): Upstash when connected, else memory. */
  formUsage?: FormUsageStore
  /** The model that reads uploaded forms (OPENAI_FORM_MODEL, default gpt-5.4-mini). */
  formModel?: string
  /** Signs one-tap approval links (caseLinks.ts): the staff session's secret, else the visitor-code key. */
  linkSecret?: string
  /** The most a staff member may approve, in naira (APPROVAL_LIMIT_STAFF); above it, a manager. */
  approvalLimit?: number
  /** One-tap approval links already used: Upstash when connected, else memory (caseLinks.ts). */
  usedLinks?: UsedLinks
  /** "This case is being looked into or decided": Upstash when connected, else memory (requestWrites.ts). */
  locks?: Locks
  /** The bank's own systems, for signed-in staff's casework (cases.ts). None is connected yet: no
   *  setting turns one on. Without it, staff's requests are looked into only in practice mode. */
  bank?: CaseDeps['bank']
}

/** The server's settings, from environment variables (.env.local locally, Vercel's settings when deployed). */
export function keysFromEnv(env: Record<string, string | undefined>): VoiceKeys {
  return {
    openai: env.OPENAI_API_KEY || undefined,
    gemini: env.GEMINI_API_KEY || undefined,
    geminiForStaff: env.GEMINI_STAFF_VOICE === 'on',
    ...privacyFromEnv(env),
    mock: env.VOICE_MOCK === '1',
    understandModel: env.OPENAI_UNDERSTAND_MODEL || undefined,
    privateReplies: env.PRIVATE_REPLIES === 'off' ? false : undefined,
    guestDailyLimit: Number(env.GUEST_DAILY_LIMIT) || undefined,
    guestUnlimited: env.GUEST_LIMITS === 'off',
    staffPasscode: env.STAFF_PASSCODE || undefined,
    statsKey: env.STATS_KEY || undefined,
    openaiSpeech: env.OPENAI_SPEECH === 'speech' ? 'speech' : 'realtime',
    realtimeUrl: env.OPENAI_REALTIME_URL || undefined,
    counters: countersFromEnv(env),
    costStore: costStoreFromEnv(env),
    contact: contactFromEnv(env),
    feedbackStore: feedbackStoreFromEnv(env),
    staff: staffAuthFromEnv(env),
    requestStore: requestStoreFromEnv(env),
    dutyStore: dutyStoreFromEnv(env),
    visitorSecret: visitorSecretFrom(env),
    formStore: formStoreFromEnv(env),
    formUsage: formUsageFromEnv(env),
    formModel: env.OPENAI_FORM_MODEL || undefined,
    linkSecret: linkSecretFrom(env),
    approvalLimit: approvalLimitFrom(env.APPROVAL_LIMIT_STAFF),
    usedLinks: usedLinksFromEnv(env),
    locks: locksFromEnv(env),
  }
}

/** Same text, compared without leaking how much of it matched. */
const sameSecret = (a: string, b: string) => timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest())

/** A request from this machine itself (a laptop running the app), not through the internet. */
function fromThisMachine(req: IncomingMessage) {
  return /^(::1|127\.0\.0\.1|::ffff:127\.0\.0\.1)$/.test(req.socket.remoteAddress ?? '') && !req.headers['x-forwarded-for']
}

/** Where the demo's usage counts go: this machine's tries are kept apart from the live site's. */
const spaceOf = (req: IncomingMessage): Space => (fromThisMachine(req) ? 'demo-local' : 'demo')

/** The request comes from a signed-in staff member (with staff accounts set up); otherwise from the
 *  staff console with the right passcode (or none is needed). */
async function staffAllowed(keys: VoiceKeys, counters: Counters, req: IncomingMessage) {
  if (keys.staff) return !!(await staffOf(keys.staff, counters, req))
  // No staff sign-in set up at all: a laptop running the app for itself. From anywhere else the paid
  // services stay closed (a deployment must set staff accounts or the passcode), so nobody can use
  // them, uncapped, just by leaving out the guest marker.
  if (!keys.staffPasscode) return fromThisMachine(req)
  const given = req.headers['x-assisa-staff']
  return typeof given === 'string' && given.length > 0 && sameSecret(given, keys.staffPasscode)
}

/** The request proves it is the bank's own: a valid staff session, or the right passcode. Such a
 *  request is never a guest's, whatever it says about itself (bankPrivacy.ts). A laptop running the
 *  app for itself proves nothing, so "Try the demo" there stays a guest. */
async function provenStaff(keys: VoiceKeys, counters: Counters, req: IncomingMessage) {
  if (keys.staff) return !!(await staffOf(keys.staff, counters, req))
  const given = req.headers['x-assisa-staff']
  return !!keys.staffPasscode && typeof given === 'string' && given.length > 0 && sameSecret(given, keys.staffPasscode)
}

/** Who may use the saved requests (requests.ts). With staff accounts: the signed-in staff member, by
 *  their account's branch and role. Otherwise the demo sign-in, behind the passcode, or with none
 *  set, from this machine only (saved requests hold customers' details, unlike the voice). */
async function requestsAccess(keys: VoiceKeys, counters: Counters, req: IncomingMessage): Promise<Access> {
  const guest = req.headers['x-assisa-guest'] === '1'
  if (guest) return { guest, allowed: false }
  if (keys.staff) {
    const who = await staffOf(keys.staff, counters, req)
    const account = who?.account
    // The kiosk's tablet: a limited session (what it may do is decided where each route is handled).
    const kiosk = who?.note.k ? { kiosk: kioskKeyOf(who.note) } : {}
    return { guest, allowed: !!account, needed: 'Staff sign-in needed', actor: account && { id: account.email, name: account.name, branch: account.branch, access: account.role }, accounts: true, ...kiosk }
  }
  const allowed = keys.staffPasscode ? await staffAllowed(keys, counters, req) : fromThisMachine(req)
  return { guest, allowed, needed: 'Staff passcode needed', actor: demoActorOf(req) }
}

const MAX_TEXT = 1200
const MAX_AUDIO = 10 * 1024 * 1024 // 10 MB of WAV is minutes of speech; answers are seconds

// ── Providers ──

const OPENAI_TTS = 'https://api.openai.com/v1/audio/speech'
const OPENAI_STT = 'https://api.openai.com/v1/audio/transcriptions'
// The speaking model and voices are in voiceProfile.ts; how Assisa speaks, in src/features/voice/instructions.ts.
const OPENAI_STT_MODEL = 'gpt-transcribe'

const GEMINI_API = 'https://generativelanguage.googleapis.com/v1beta/interactions'
// Gemini voice models, best first. On the free tier each has its own small daily allowance
// (gemini-3.8-flash-tts: 10 requests a day), so when one runs out the next takes over.
const GEMINI_MODELS = ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts', 'gemini-3.1-flash-tts-preview', 'gemini-2.5-flash-preview-tts']
const GEMINI_VOICES = new Set(['Sulafat', 'Vindemiatrix', 'Achernar', 'Callirrhoe', 'Achird', 'Algieba'])

/** Words customers in a Nigerian branch are likely to say, so listening spells them right. */
const KEYWORDS = ['naira', 'POS', 'ATM', 'USSD', 'BVN', 'NIN', 'Ikoyi', 'Yaba', 'Lagos', 'Abeokuta', 'Ogun', 'transfer', 'debit', 'reversal']
/** Common Yoruba, Igbo, Hausa and other Nigerian names, so they aren't misheard as English words
 *  ("Emmanuel" → "Manual", "Nwaeze" → "Wise"). Chosen for the sounds listening finds hardest:
 *  Igbo nasal starts (Nw, Nn, Ng), Yoruba "Olu"/"Oluwa" and "Ade" names, and common surnames.
 *  Any name works without being here: this only helps the common ones come out right first time. */
const NIGERIAN_NAMES = [
  'Adebayo', 'Adewale', 'Ayodele', 'Babatunde', 'Bolaji', 'Folake', 'Funmilayo', 'Kehinde', 'Taiwo', 'Tosin', 'Tunde', 'Yetunde', 'Olumide', 'Oluwaseun', 'Oluwatobi', 'Olamiposi', 'Oyerinde', 'Adeyemi', 'Balogun', 'Ogundeyi', 'Temitope', 'Damilola', 'Opeyemi',
  'Chiamaka', 'Chidi', 'Chinedu', 'Chukwuemeka', 'Chioma', 'Emeka', 'Ifeoma', 'Ikechukwu', 'Ngozi', 'Nkechi', 'Nnamdi', 'Nneka', 'Obinna', 'Uche', 'Okafor', 'Okonkwo', 'Eze', 'Nwaeze', 'Nwosu', 'Nwachukwu', 'Nwankwo', 'Nwafor', 'Nwabueze', 'Nwogu', 'Nwoye', 'Okeke', 'Ogbonna', 'Ugwu',
  'Aminu', 'Abubakar', 'Fatima', 'Ibrahim', 'Musa', 'Bello', 'Hauwa', 'Zainab', 'Aisha', 'Abdullahi', 'Yusuf', 'Effiong', 'Bassey', 'Osagie', 'Ejiro', 'Emmanuel',
]
const EMAIL_WORDS = ['gmail', 'yahoo', 'hotmail', 'outlook', 'dot com']
const STT_CONTEXT = 'A customer at a Nigerian bank branch describing a complaint about a transaction, in Nigerian English or Nigerian Pidgin: amounts in naira, dates, phone and account numbers, Yoruba, Igbo and Hausa names, and addresses.'
/** For any other form the bank has published. */
const FORM_STT_CONTEXT = 'A customer at a Nigerian bank branch answering the questions on a bank form, in Nigerian English or Nigerian Pidgin: names, dates, amounts in naira, phone and account numbers, Yoruba, Igbo and Hausa names, occupations and addresses.'

/** What the customer is about to say, in the transcriber's own terms. */
const EXPECT_CONTEXT: Record<string, string> = {
  email: 'The customer is now saying their email address. They may spell it letter by letter, say digits as words, and say "at" for @, "dot" for a full stop and "underscore" for _. Write it as an email address, without spaces.',
  phone: 'The customer is now saying a Nigerian phone number, digit by digit (for example 0803 123 4567). Write the digits.',
  account: 'The customer is now saying their 10-digit bank account number. Write the digits.',
  name: 'The customer is now saying or spelling their name. It is probably a Yoruba, Igbo, Hausa, other Nigerian or English name, often surname first. Spell it as Nigerians do: Igbo names often start with Nw, Nn or Ng (Nwaeze, Nnamdi, Ngozi) and use ch, kw, gb, kp; Yoruba names often start with Olu, Oluwa, Ade, Ayo or Ogun. If they spell it letter by letter, write the letters separated by hyphens (N-W-A-E-Z-E). "Double u" is W.',
  address: 'The customer is now saying their home address in Nigeria: house number, street, area, city and state.',
  reference: 'The customer is now reading a transaction reference or session ID: letters and digits.',
}

/** Timings only, never what was said: logs must not hold customer details (PRD v1.2 §11). */
const log = (what: string, status: number | string, started: number, extra = '') =>
  console.info(`[voice] ${what} ${status} in ${Date.now() - started} ms${extra ? ` (${extra})` : ''}`)

// ── Helpers ──

/** From here on, audio written to `res` goes out squeezed with `codec`; anything else (an error
 *  in JSON) goes out as it is. A fixed line's audio may be cached by the CDN. */
function squeeze(res: ServerResponse, codec: Codec, cacheable: boolean) {
  res.setHeader('X-Audio-Codec', codec)
  const isAudio = () => String(res.getHeader('Content-Type') ?? '').startsWith('audio/')
  const audioDone = () => {
    if (cacheable && res.statusCode === 200) res.setHeader('Cache-Control', FIXED_CACHE)
  }
  if (codec === 'pcm') {
    const end = res.end.bind(res) as (chunk?: unknown) => ServerResponse
    res.end = ((chunk?: unknown) => {
      if (isAudio() && !res.headersSent) audioDone()
      return end(chunk)
    }) as typeof res.end
    const write = res.write.bind(res) as (chunk: Uint8Array) => boolean
    res.write = ((chunk: Uint8Array) => {
      if (isAudio() && !res.headersSent) audioDone()
      return write(chunk)
    }) as typeof res.write
    return
  }
  const enc = encoderFor(codec)
  const write = res.write.bind(res) as (chunk: Uint8Array) => boolean
  const end = res.end.bind(res) as (chunk?: unknown) => ServerResponse
  res.write = ((chunk: Uint8Array) => {
    if (!isAudio()) return write(chunk)
    if (!res.headersSent) audioDone()
    const out = enc.push(chunk)
    return out.length ? write(out) : true
  }) as typeof res.write
  res.end = ((chunk?: unknown) => {
    if (!isAudio()) return end(chunk)
    if (!res.headersSent) audioDone()
    const body = chunk instanceof Uint8Array ? enc.push(chunk) : new Uint8Array(0)
    const tail = enc.flush()
    if (body.length) write(body)
    return end(tail.length ? tail : undefined)
  }) as typeof res.end
}

function startAudio(res: ServerResponse, model: string) {
  res.statusCode = 200
  res.setHeader('X-TTS-Model', model)
  res.setHeader('Content-Type', 'audio/l16; rate=24000; channels=1')
  res.setHeader('Cache-Control', 'no-store')
}

/** Pass a raw audio stream straight through to the browser as it arrives; how many bytes it was. */
async function pipe(body: ReadableStream<Uint8Array>, req: IncomingMessage, res: ServerResponse) {
  const reader = body.getReader()
  req.on('close', () => void reader.cancel().catch(() => {}))
  let bytes = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      bytes += value.length
      res.write(value)
    }
  } finally {
    res.end()
  }
  return bytes
}

/** Hears what a paid call used, for the cost per conversation (costs.ts); undefined: no report. */
type OnUsage = (usage: Usage | undefined) => void

// ── Speaking: OpenAI ──

/** Voices OpenAI's speech service refused (e.g. a voice only offered in GPT-Live). In memory: a restart tries again. */
const refusedVoices = new Set<string>()
export const resetRefusedVoices = () => refusedVoices.clear()

/** Ask OpenAI to say a line. If it refuses the chosen voice itself (400, unknown voice), the line is
 *  said in the default voice instead, so Assisa never goes silent; `voice` says which one spoke. */
export async function requestOpenAISpeech(key: string, text: string, voice: string, instructions: string, send: typeof fetch = fetch): Promise<{ upstream: Response | null; voice: string }> {
  const ask = (v: string) =>
    send(OPENAI_TTS, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: OPENAI_TTS_MODEL, input: text, voice: v, instructions, response_format: 'pcm' }),
    }).catch(() => null)
  const chosen = openaiVoice(voice)
  if (chosen !== DEFAULT_OPENAI_VOICE && !refusedVoices.has(chosen)) {
    const upstream = await ask(chosen)
    if (upstream?.status !== 400) return { upstream, voice: chosen }
    const detail = await upstream.text().catch(() => '')
    if (!/voice/i.test(detail)) return { upstream: new Response(detail, { status: 400 }), voice: chosen }
    refusedVoices.add(chosen)
  }
  return { upstream: await ask(DEFAULT_OPENAI_VOICE), voice: DEFAULT_OPENAI_VOICE }
}

/** The day OpenAI shuts down gpt-4o-mini-tts: after it, the old speech model is no fallback. */
const OLD_SPEECH_ENDS = Date.parse('2027-01-06T00:00:00Z')

/** OpenAI's realtime voice (realtimeSpeech.ts). True if the line was spoken, or at least started:
 *  false (nothing sent yet) lets the caller try the old speech model instead. */
async function speakOpenAIRealtime(keys: VoiceKeys, text: string, voice: string, instructions: string, whole: boolean, res: ServerResponse, onUsage?: OnUsage): Promise<boolean> {
  const started = Date.now()
  const spoke = REALTIME_VOICES.includes(voice) ? voice : DEFAULT_OPENAI_VOICE
  const stop = new AbortController()
  res.on('close', () => {
    if (!res.writableEnded) stop.abort() // the browser stopped listening
  })
  let first = true
  const say = (firstAudioMs?: number) =>
    speakRealtime(
      { key: keys.openai!, text, voice: spoke, instructions, url: keys.realtimeUrl, whole, firstAudioMs },
      (pcm) => {
        if (first) {
          first = false
          res.setHeader('X-TTS-Voice', spoke)
          startAudio(res, OPENAI_REALTIME_MODEL)
          log('openai realtime speech', 200, started, 'first audio on its way')
        }
        res.write(pcm)
      },
      stop.signal,
    )
  try {
    const said = await say().catch((e: unknown) => {
      if (!(e instanceof NotTheLine)) throw e
      // It answered the line instead of reading it, and nobody heard it: asked once more.
      onUsage?.(usageFromRealtime(OPENAI_REALTIME_MODEL, e.usage))
      log('openai realtime speech', 'asked again', started, e.message)
      // Both tries share 12 seconds: the form screen gives up at 20, and the other voice needs its turn.
      return say(Math.max(2_000, 12_000 - (Date.now() - started)))
    })
    // It went on talking, or stopped part way: broken off, so the app and the CDN never keep this copy.
    if (!said.complete) res.destroy()
    else res.end()
    onUsage?.(usageFromRealtime(OPENAI_REALTIME_MODEL, said.usage))
    // Never the words: only whether the model read the line as written.
    const note = [said.wentOff ? 'stopped: it went on to say something else' : said.complete ? '' : 'cut short', said.sameWords === false ? 'its words differed from the line' : ''].filter(Boolean).join(', ')
    log('openai realtime speech', 'done', started, note)
    return true
  } catch (e) {
    const status = e instanceof RealtimeError ? e.status : 502
    log('openai realtime speech', status, started, e instanceof Error ? e.message : 'failed')
    if (e instanceof NotTheLine) onUsage?.(usageFromRealtime(OPENAI_REALTIME_MODEL, e.usage))
    // Nobody is listening any more: the other voice isn't asked (and paid) for it.
    if (stop.signal.aborted) return true
    if (!first) {
      res.end()
      onUsage?.(undefined) // cut short: no usage report came
      return true
    }
    if (Date.now() >= OLD_SPEECH_ENDS) {
      json(res, status === 429 ? 429 : 502, { error: 'Voice service unavailable', status, detail: e instanceof Error ? e.message : '' })
      return true
    }
    return false
  }
}

async function speakOpenAI(keys: VoiceKeys, text: string, style: string, voice: string, pronounce: string, language: string, whole: boolean, req: IncomingMessage, res: ServerResponse, onUsage?: OnUsage) {
  const key = keys.openai!
  // Assisa's voice profile (in Pidgin, a Pidgin accent), plus this line's feeling (tone.ts) and how to say its names.
  const instructions = openaiInstructions(style, pronounce, language)
  // The realtime voice first; until 6 January 2027, the old speech model if it fails to start.
  if (keys.openaiSpeech !== 'speech' && (await speakOpenAIRealtime(keys, text, openaiVoice(voice), instructions, whole, res, onUsage))) return
  const started = Date.now()
  const { upstream, voice: spoke } = await requestOpenAISpeech(key, text, voice, instructions)
  res.setHeader('X-TTS-Voice', spoke)
  if (!upstream?.ok || !upstream.body) {
    const status = upstream?.status ?? 0
    const detail = upstream ? (await upstream.text().catch(() => '')).slice(0, 400) : 'network error'
    log('openai speech', status, started)
    // 429 = rate limit or no credit left; 401 = bad key.
    return json(res, status === 429 ? 429 : 502, { error: 'Voice service unavailable', status, detail })
  }
  log('openai speech', 200, started, 'first audio on its way')
  startAudio(res, OPENAI_TTS_MODEL)
  const bytes = await pipe(upstream.body, req, res)
  onUsage?.(usageFromSpeechAudio(OPENAI_TTS_MODEL, bytes, text))
}

// ── Speaking: Gemini ──

/** When each Gemini model's free allowance comes back (ms since epoch). In memory: a restart re-checks. */
const restingUntil = new Map<string, number>()
const geminiAvailable = () => GEMINI_MODELS.filter((m) => (restingUntil.get(m) ?? 0) <= Date.now())

/** "Please retry in 9h34m6s" → milliseconds (default: one hour). */
function retryAfter(detail: string): number {
  const m = detail.match(/retry in (?:(\d+)h)?(?:(\d+)m)?(?:([\d.]+)s)?/i)
  if (!m || !(m[1] || m[2] || m[3])) return 3_600_000
  return ((Number(m[1] ?? 0) * 60 + Number(m[2] ?? 0)) * 60 + Number(m[3] ?? 0)) * 1000
}

async function speakGemini(key: string, text: string, style: string, voice: string, req: IncomingMessage, res: ServerResponse) {
  const ask = (model: string, withStyle: boolean) =>
    fetch(GEMINI_API, {
      method: 'POST',
      headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        stream: true,
        input: [{ type: 'user_input', content: [{ type: 'text', text, annotations: withStyle && style ? [{ type: 'speech_metadata', style }] : [] }] }],
        response_format: { type: 'audio', mime_type: 'audio/l16', sample_rate: 24000 },
        generation_config: { speech_config: [{ voice: GEMINI_VOICES.has(voice) ? voice : 'Sulafat' }] },
      }),
    }).catch(() => null)

  // Try the models in order, skipping any that are resting.
  let upstream: Response | null = null
  let used = ''
  let lastStatus = 0
  let lastDetail = ''
  for (const model of geminiAvailable()) {
    let attempt = await ask(model, true)
    // An older model that doesn't accept the delivery note: try once without it.
    if (attempt && attempt.status === 400 && style) attempt = await ask(model, false)
    if (attempt?.ok && attempt.body) {
      upstream = attempt
      used = model
      break
    }
    lastStatus = attempt?.status ?? 0
    lastDetail = attempt ? (await attempt.text().catch(() => '')).slice(0, 400) : 'network error'
    if (lastStatus === 429) restingUntil.set(model, Date.now() + retryAfter(lastDetail))
    else break // not a quota problem (e.g. offline): don't burn the other models' allowances
  }
  if (!upstream?.body) {
    return json(res, geminiAvailable().length === 0 || lastStatus === 429 ? 429 : 502, { error: 'Voice service unavailable', status: lastStatus, detail: lastDetail })
  }

  startAudio(res, used)
  // Gemini sends server-sent events; pass on just the audio bytes, as they arrive.
  const reader = upstream.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  req.on('close', () => void reader.cancel().catch(() => {}))
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      let cut
      while ((cut = buffer.indexOf('\n\n')) >= 0) {
        const event = buffer.slice(0, cut)
        buffer = buffer.slice(cut + 2)
        const line = event.split('\n').find((l) => l.startsWith('data:'))
        if (!line) continue
        try {
          const data = JSON.parse(line.slice(5).trim()) as { delta?: { type?: string; data?: string } }
          if (data.delta?.type === 'audio' && data.delta.data) res.write(Buffer.from(data.delta.data, 'base64'))
        } catch {
          // a non-JSON keep-alive line: ignore
        }
      }
    }
  } finally {
    res.end()
  }
}

// ── Practice mode ──

/** A soft two-note chime, roughly as long as the text would take to say (capped), as 16-bit PCM. */
function mockSpeech(text: string): Buffer {
  const seconds = Math.min(1.2, 0.2 + text.length * 0.004)
  const n = Math.round(24000 * seconds)
  const out = Buffer.alloc(n * 2)
  for (let i = 0; i < n; i++) {
    const t = i / 24000
    const f = t < seconds / 2 ? 523 : 659
    const env = Math.min(1, t * 20, (seconds - t) * 20)
    out.writeInt16LE(Math.round(Math.sin(2 * Math.PI * f * t) * 0.15 * env * 32767), i * 2)
  }
  return out
}

/** 16-bit audio at 16 kHz → a WAV file. */
function wav16k(pcm: Uint8Array): Buffer {
  const head = Buffer.alloc(44)
  head.write('RIFF', 0)
  head.writeUInt32LE(36 + pcm.length, 4)
  head.write('WAVEfmt ', 8)
  head.writeUInt32LE(16, 16)
  head.writeUInt16LE(1, 20) // PCM
  head.writeUInt16LE(1, 22) // mono
  head.writeUInt32LE(16000, 24)
  head.writeUInt32LE(32000, 28)
  head.writeUInt16LE(2, 32)
  head.writeUInt16LE(16, 34)
  head.write('data', 36)
  head.writeUInt32LE(pcm.length, 40)
  return Buffer.concat([head, pcm])
}

// ── Endpoints ──

/** A line with nothing personal in it: no digits, no email, no names to pronounce. Only these may be
 *  asked for with GET and kept in the CDN's cache (the browser decides with keepable.ts; this checks). */
export const fixedLine = (text: string, pronounce: string) => !pronounce && !/[\d@]/.test(text) && text.length <= 400

/** Cache-friendly copies of fixed lines: the same words, voice and delivery always give the same
 *  audio, so the CDN keeps them for a year (the app's voice version is in the address). */
const FIXED_CACHE = 'public, max-age=86400, s-maxage=31536000, immutable'

/** May this caller's lines go to the Gemini voice? It runs on a free allowance, whose terms for what
 *  Google may do with the text aren't confirmed: fine for "Try the demo" (made-up details), not for a
 *  bank's customers. So a signed-in session (staff, the branch kiosk, the passcode, this machine) is
 *  never sent there unless GEMINI_STAFF_VOICE=on says the bank has agreed. Practice mode sends nothing. */
export const mayUseGemini = (keys: Pick<VoiceKeys, 'geminiForStaff' | 'mock'>, guest: boolean) => guest || !!keys.geminiForStaff || !!keys.mock

/** What the outside voice is not asked to say in Bank Privacy Mode: the browser shows it on the
 *  screen, and she says a safe fixed line in its place (src/features/voice/tts/oneVoice.ts). */
/** Bank Privacy Mode's conversation path is on (PRIVATE_REPLIES, converse.ts). */
const repliesOn = (keys: Pick<VoiceKeys, 'privateReplies'>) => keys.privateReplies !== false
/** What generated replies are signed with: a server secret, the same on every instance. */
export const signingKey = (keys: VoiceKeys) => replyKey(keys.linkSecret || keys.visitorSecret || keys.openai)

export const NOT_APPROVED = 'Bank Privacy Mode: only approved fixed lines are said by the outside voice'

/** `privateForms`: Bank Privacy Mode for this caller, with the bank's published forms (their
 *  questions are fixed lines too); undefined outside it. */
async function tts(keys: VoiceKeys, guest: boolean, req: IncomingMessage, res: ServerResponse, onUsage?: OnUsage, privateForms?: () => Promise<readonly FormWords[]>) {
  let input: { provider?: unknown; text?: unknown; style?: unknown; voice?: unknown; pronounce?: unknown; codec?: unknown; language?: unknown; generated?: unknown; whole?: unknown }
  const fixed = req.method === 'GET'
  if (fixed) {
    input = Object.fromEntries(new URL(req.url ?? '', 'http://local').searchParams)
  } else {
    try {
      input = JSON.parse((await readBody(req, 20_000)).toString('utf8'))
    } catch {
      return json(res, 400, { error: 'Bad request' })
    }
  }
  const text = typeof input.text === 'string' ? input.text.trim().slice(0, MAX_TEXT) : ''
  if (!text) return json(res, 400, { error: 'No text' })
  const style = typeof input.style === 'string' ? input.style.slice(0, 300) : ''
  const voice = typeof input.voice === 'string' ? input.voice : ''
  // A signed-in session that asks for the Gemini voice gets the line in the OpenAI voice instead
  // (Assisa never goes silent over it), unless the setting allows Gemini for staff.
  const provider = input.provider === 'gemini' && mayUseGemini(keys, guest) ? 'gemini' : 'openai'
  if (provider !== input.provider && input.provider === 'gemini') console.info('[voice] the Gemini voice is not used for signed-in sessions: said with OpenAI')
  const pronounce = typeof input.pronounce === 'string' ? input.pronounce.slice(0, 400) : ''
  // The conversation's language: Nigerian Pidgin gets a Pidgin accent; anything else is English.
  const language = input.language === 'pcm' ? 'pcm' : 'en'
  if (fixed && !fixedLine(text, pronounce)) return json(res, 400, { error: 'Only fixed lines can be fetched this way' })
  // Bank Privacy Mode: only an approved fixed line goes to the outside voice, whichever voice it is.
  // Nothing else may ride along: no names to pronounce (a customer's), and no delivery note but
  // Assisa's own. Anything else is refused here, before a word of it is passed on.
  // A reply written for this moment (converse.ts) is voiced only if the server signed it, it passes
  // the checks again, and everything around it is approved fixed wording. It is never kept (POST).
  const forms = privateForms ? await privateForms() : []
  const generated = !fixed && repliesOn(keys) && input.generated !== undefined
  if (privateForms && (pronounce || (style && !STYLES.has(style)) || !(isApprovedLine(text, forms) || (generated && approvedWithGenerated(text, input.generated, signingKey(keys), forms))))) {
    return json(res, 403, { error: NOT_APPROVED, status: 403, detail: ON_DEVICE })
  }
  // Smaller audio for slow connections (see src/features/voice/codecs.ts).
  const codec: Codec = CODECS.includes(input.codec as Codec) ? (input.codec as Codec) : 'pcm'
  squeeze(res, codec, fixed)

  if (keys.mock) {
    // Practice usage, as if the realtime voice had said it (Gemini's free allowance isn't priced).
    if (provider === 'openai') onUsage?.(practiceSpeaking(OPENAI_REALTIME_MODEL, text, openaiInstructions(style, pronounce, language).length))
    startAudio(res, 'practice-mode')
    return res.end(mockSpeech(text))
  }
  if (provider === 'openai') {
    if (!keys.openai) return json(res, 503, { error: 'OPENAI_API_KEY is not set in apps/staff-app/.env.local' })
    return speakOpenAI(keys, text, style, voice, pronounce, language, input.whole === true, req, res, onUsage)
  }
  if (!keys.gemini) return json(res, 503, { error: 'GEMINI_API_KEY is not set in apps/staff-app/.env.local' })
  return speakGemini(keys.gemini, text, language === 'pcm' ? [PIDGIN_STYLE, style].filter(Boolean).join('; ') : style, voice, req, res)
}

async function stt(keys: VoiceKeys, req: IncomingMessage, res: ServerResponse, onUsage?: OnUsage) {
  const started = Date.now()
  const query = new URL(req.url ?? '', 'http://local').searchParams
  const expect = query.get('expect') ?? 'general'
  const context = query.get('topic') === 'form' ? FORM_STT_CONTEXT : STT_CONTEXT
  const names = (query.get('names') ?? '')
    .split(',')
    .flatMap((n) => n.trim().split(/\s+/))
    .filter((n) => /^[\p{L}'’-]{2,30}$/u.test(n))
    .slice(0, 6)
  let audio: Buffer
  try {
    audio = await readBody(req, MAX_AUDIO)
  } catch {
    return json(res, 413, { error: 'Audio too large' })
  }
  // On a slow line the browser sends the answer as μ-law (half the size): back to a WAV file here.
  if (/x-mulaw/i.test(String(req.headers['content-type'] ?? ''))) audio = wav16k(decodeToPcm16(new Uint8Array(audio), 'mulaw'))
  if (audio.length < 1000) return json(res, 400, { error: 'No audio' })
  const seconds = Math.max(0, audio.length - 44) / 32000 // 16 kHz, 16-bit mono WAV
  if (keys.mock) {
    onUsage?.(practiceListening(OPENAI_STT_MODEL, seconds))
    return json(res, 200, { text: 'I would like to speak, please.' })
  }
  if (!keys.openai) return json(res, 503, { error: 'OPENAI_API_KEY is not set in apps/staff-app/.env.local' })

  const send = (withHints: boolean) => {
    const form = new FormData()
    form.append('model', OPENAI_STT_MODEL)
    form.append('file', new Blob([new Uint8Array(audio)], { type: 'audio/wav' }), 'answer.wav')
    form.append('prompt', [context, EXPECT_CONTEXT[expect]].filter(Boolean).join(' '))
    if (withHints) {
      form.append('languages[]', 'en')
      const words = [...names, ...KEYWORDS]
      // So that "Osun" is not written as "Oshun" or "Ocean".
      if (expect === 'general' || expect === 'address') words.push(...STATES)
      if (expect === 'name' || expect === 'email' || expect === 'general') words.push(...NIGERIAN_NAMES)
      if (expect === 'email') words.push(...EMAIL_WORDS)
      for (const k of [...new Set(words)]) form.append('keywords[]', k)
    }
    return fetch(OPENAI_STT, { method: 'POST', headers: { Authorization: `Bearer ${keys.openai}` }, body: form }).catch(() => null)
  }
  let upstream = await send(true)
  // If the hints are ever rejected, try once without them rather than lose the answer.
  if (upstream?.status === 400) upstream = await send(false)
  if (!upstream?.ok) {
    const status = upstream?.status ?? 0
    const detail = upstream ? (await upstream.text().catch(() => '')).slice(0, 400) : 'network error'
    log('openai listening', status, started, expect)
    return json(res, status === 429 ? 429 : 502, { error: 'Listening service unavailable', status, detail })
  }
  const data = (await upstream.json().catch(() => ({}))) as { text?: string; usage?: unknown }
  onUsage?.(usageFromTranscription(OPENAI_STT_MODEL, data.usage, seconds))
  const text = (data.text ?? '').trim()
  log('openai listening', 200, started, `${expect}, ${(audio.length / 32000).toFixed(1)} s audio, ${text.length} characters`)
  return json(res, 200, { text })
}

/** The API's request handler, for the Vite servers and for the Vercel Function. */
export function apiHandler(keys: VoiceKeys) {
  const fail = (res: ServerResponse) => (e: unknown) => {
    // Whether a session was signed out can't be read right now: "not now", never "signed out" (staffAuth.ts).
    if (e instanceof SessionCheckUnavailable) {
      if (!res.headersSent) {
        res.setHeader('Retry-After', '5')
        json(res, 503, { error: CANT_CHECK, code: SESSION_CHECK_CODE, status: 503, detail: CANT_CHECK })
      } else res.end()
      return
    }
    // The code's error only (never what the customer said).
    console.error(`[voice] error: ${e instanceof Error ? e.message : String(e)}`)
    if (!res.headersSent) json(res, 500, { error: 'Voice service error' })
    else res.end()
  }
  const counters = keys.counters ?? memoryCounters()
  setCounters(counters)
  setVisitorSecret(keys.visitorSecret)
  const feedbackStore = keys.feedbackStore ?? memoryFeedbackStore()
  const costStore = keys.costStore ?? memoryCostStore()
  const requestStore = keys.requestStore ?? memoryRequestStore()
  const formStore = keys.formStore ?? memoryFormStore()
  const formUsage = keys.formUsage ?? memoryFormUsage()
  const dutyStore = keys.dutyStore ?? memoryDutyStore()
  /** The bank's published forms, for the fixed lines the outside voice may say in Bank Privacy Mode
   *  (their questions). Read again after a minute, so a newly published form's questions are known. */
  let formsRead: { at: number; forms: Promise<readonly FormWords[]> } | undefined
  const publishedForms = () => {
    if (!formsRead || Date.now() - formsRead.at > 60_000) {
      const forms = formStore
        .list()
        .then((records) => records.filter((r) => r.status === 'published').map((r) => r.form))
        .catch(() => [])
      formsRead = { at: Date.now(), forms }
    }
    return formsRead.forms
  }
  const cases = {
    store: requestStore,
    counters,
    accounts: !!keys.staff,
    staffLimit: keys.approvalLimit,
    linkKey: linkKeyFrom((keys.staff?.ready ? keys.staff.secrets[0] : undefined) || keys.linkSecret),
    usedLinks: keys.usedLinks ?? memoryUsedLinks(),
    locks: keys.locks ?? memoryLocks(),
    bank: keys.bank,
    practice: !!keys.mock,
    guestUnlimited: !!keys.guestUnlimited,
  }
  /** The staff at a branch: its staff accounts, or the demo staff without them. */
  const roster = (branch: string): Rostered[] =>
    keys.staff ? keys.staff.accounts.filter((a) => a.branch === branch).map((a) => ({ id: a.email, name: a.name })) : STAFF.filter((s) => s.branch === branch).map((s) => ({ id: s.id, name: s.name }))
  /** A form's details, for checking saved requests: the complaint form's, or a published form's. */
  const formKeys: FormKeys = async (id, forNew) => {
    if (id === WORKFLOW.id) return FIELD_KEYS
    const record = await formStore.get(id)
    if (!record || record.status === 'draft' || (forNew && record.status !== 'published')) return undefined
    return new Set(record.form.fields.map((f) => f.key))
  }
  /** The labels of a form's details, for the audit lines of its requests (they may name only these). */
  const formLabels: FormLabels = async (id) => (id === WORKFLOW.id ? new Set(WORKFLOW.fields.map((f) => f.label)) : new Set((await formStore.get(id))?.form.fields.map((f) => f.label) ?? []))
  const handler = (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const url = (req.url ?? '').split('?')[0]
    if (url === '/api/voice/status') {
      const status = (gemini: boolean) =>
        json(res, 200, {
          mock: !!keys.mock,
          openai: { configured: !!keys.openai || !!keys.mock },
          gemini: { configured: gemini, available: keys.mock ? GEMINI_MODELS.length : gemini ? geminiAvailable().length : 0 },
          understand: { configured: !!keys.openai || !!keys.mock, model: keys.understandModel || DEFAULT_UNDERSTAND_MODEL },
          limits: counters.kind,
          // Bank Privacy Mode, and whether "Try the demo" may be used here (bankPrivacy.ts).
          privacy: { bank: bankPrivacy(keys), replies: bankPrivacy(keys) && repliesOn(keys) },
          demo: { open: guestDemoOpen(keys) },
          contact: { configured: !!keys.contact?.resendKey && !!keys.contact.to },
          // Only when a real bank system is connected; left out otherwise (read as "not connected").
          ...(keys.bank ? { bank: { connected: true } } : {}),
        })
      const set = !!keys.gemini || !!keys.mock
      // A signed-in staff member isn't offered a voice their lines would never be sent to.
      if (set && keys.staff && !mayUseGemini(keys, false)) {
        res.setHeader('Cache-Control', 'no-store')
        return void staffOf(keys.staff, counters, req)
          .then((who) => status(!who))
          // Can't tell who is signed in just now: no voice they might not be sent to is offered.
          .catch((e: unknown) => (e instanceof SessionCheckUnavailable ? status(false) : fail(res)(e)))
      }
      return status(set)
    }
    // The browser's report of what the page policy would have blocked: counts only (cspReport.ts).
    if (url === '/api/csp-report') return void handleCspReport(counters, req, res).catch(fail(res))
    // What it has counted, for the owner only (this machine, or the STATS_KEY): a week with nothing is the sign to enforce.
    if (url === '/api/demo/csp-reports') {
      // The same owner sign-in as the stats pages (statsKey.ts): a header, or the stats cookie; the address
      // form only for one more release, with a warning.
      const query = new URL(req.url ?? '/', 'http://local').searchParams
      return void (async () => {
        if (!fromThisMachine(req)) {
          const access = await statsAccess(req, query, keys.statsKey)
          if (!access.ok) return access.refused ? json(res, 401, { error: WRONG_KEY }) : next()
          if (access.via === 'url') warnUrlKey()
        }
        res.setHeader('X-Robots-Tag', 'noindex')
        res.setHeader('Cache-Control', 'no-store')
        const days = Math.min(30, Math.max(1, Math.floor(Number(query.get('days'))) || 7))
        json(res, 200, await cspSummary(counters, days))
      })().catch(fail(res))
    }
    // The contact forms (the website's and the demo's "Get started"): emailed to the team.
    if (url === '/api/contact') return void handleContact(keys.contact, counters, !!keys.mock, req, res).catch(fail(res))
    // Feedback from "Try the demo": emailed to the team too.
    if (url === '/api/feedback') {
      const space = spaceOf(req)
      const keep = async (f: Feedback) => void (await Promise.all([feedbackStore.add(space, f), noteFeedback(counters, space, f)]))
      return void handleFeedback(keys.contact, counters, !!keys.mock, req, res, keep).catch(fail(res))
    }
    // Staff sign-in, sign-out and "who am I" (staffAuth.ts).
    // Signing in counts as being on duty today (staffDuty.ts).
    const staffRoute = handleStaffAuth(keys.staff, counters, url, req, res, (account) => markOnDuty(dutyStore, account.email), keys.approvalLimit ?? STAFF_APPROVAL_LIMIT)
    if (staffRoute) return void staffRoute.catch(fail(res))
    // Who is on duty: the kiosk's "Who is attending to you today?", and each staff member's switch.
    if (isDutyPath(url)) {
      return void requestsAccess(keys, counters, req)
        .then((access) => handleDuty(dutyStore, roster, access, req, res, url))
        .catch(fail(res))
    }
    // The deployed staff console asks for its passcode first (see staffAllowed).
    if (url === '/api/staff/check') {
      return void staffAllowed(keys, counters, req)
        .then((ok) => json(res, 200, { required: !!keys.staff || !!keys.staffPasscode, ok }))
        .catch(fail(res))
    }
    // The staff console's saved requests and their history (requests.ts). Never for demo guests.
    if (isRequestsPath(url)) {
      return void requestsAccess(keys, counters, req)
        .then((access) => handleRequests(requestStore, access, req, res, url, formKeys, formLabels))
        .catch(fail(res))
    }
    // Assisa's casework (cases.ts): looking into a complaint, and approving or declining what she
    // prepared, from the console or a one-tap link. Guests: the demo's own request, nothing stored.
    if (isCasesPath(url)) {
      return void requestsAccess(keys, counters, req)
        .then((access) => handleCases(cases, access, req, res, url))
        .catch(fail(res))
    }
    // A visitor's own form in "Try the demo": they upload a blank form, Assisa reads it, and they
    // fill it in by talking (guestForms.ts). Public, paid, and capped: one read a visitor a day.
    // Never the institution's forms, and never kept with them.
    if (isDemoFormPath(url)) {
      // "Try the demo" is switched off here (bankPrivacy.ts): no visitor's form is read.
      if (!guestDemoOpen(keys)) return json(res, 403, { error: DEMO_OFF, status: 403, detail: DEMO_OFF })
      // `counters` is this handler's own store (below): the same counts the paid services use.
      const deps = { key: keys.openai, model: keys.formModel || DEFAULT_FORM_MODEL, mock: !!keys.mock, counters, dailyLimit: keys.guestDailyLimit ?? 500, isOwner: ownerByCookie(req, keys.statsKey) }
      return void handleGuestForm(deps, req, res, url).catch(fail(res))
    }
    // The form the visitor chose, described for the form-first screen it is handed over to
    // (formFirst.ts, features/guest/formFirstForm.ts): the synthetic public example or their own upload.
    if (isFormFirstPath(url)) {
      return void handleFormFirst({ find: findDemoForm }, req, res, url).catch(fail(res))
    }
    // The demo's one synthetic example and a visitor's own private upload pages; never institution forms.
    if (isDemoFormsPath(url)) {
      return void handleDemoForms(req, res, url).catch(fail(res))
    }
    // The institution's forms: read from an upload, checked, published by staff (forms.ts). Staff only.
    if (isFormsPath(url)) {
      const deps = { store: formStore, counters, key: keys.openai, model: keys.formModel || DEFAULT_FORM_MODEL, mock: !!keys.mock, usage: formUsage, space: spaceOf(req) }
      return void requestsAccess(keys, counters, req)
        .then((access) => handleForms(deps, access, req, res, url))
        .catch(fail(res))
    }
    // The branch kiosk's visits (kioskStats.ts): counts and times only, from a kiosk a staff
    // member started (the same sign-in as the saved requests).
    if (url === '/api/kiosk/event') {
      if (req.method !== 'POST') return json(res, 405, { error: 'POST only' })
      if (Number(req.headers['content-length']) > MAX_KIOSK_EVENT) return json(res, 413, { error: 'Too large' })
      return void requestsAccess(keys, counters, req)
        .then(async (access) => {
          if (!access.allowed) return json(res, 401, { error: access.needed ?? 'Staff sign-in needed' })
          const event = checkKioskEvent(JSON.parse((await readBody(req, MAX_KIOSK_EVENT)).toString('utf8') || '{}'))
          if (!event) return json(res, 400, { error: 'Not a kiosk event' })
          await noteKioskEvent(counters, { space: spaceOf(req), practice: !!keys.mock }, event)
          return json(res, 200, { ok: true })
        })
        .catch((e: unknown) => {
          // Whether the session was signed out can't be read right now: 503 like the other routes, not 400.
          if (e instanceof SessionCheckUnavailable) return fail(res)(e)
          if (!res.headersSent) json(res, 400, { error: 'Bad request' })
        })
    }
    // "Try the demo" step counts (no content): a demo reached a step; today's totals for the owner.
    if (url === '/api/demo/step' && req.method === 'POST') {
      return void readBody(req, 512)
        .then((body) => {
          const data = JSON.parse(body.toString('utf8') || '{}') as { demo?: unknown; step?: unknown }
          return noteStep(counters, spaceOf(req), data.demo, data.step, visitorOf(req)).then((ok) => {
            if (!ok) return json(res, 400, { error: 'Unknown step' })
            if (data.step === 'done') void costStore.finished(spaceOf(req), !!keys.mock, String(data.demo)).catch(() => {})
            console.info(`[demo] reached "${String(data.step)}"`)
            return json(res, 200, { ok: true })
          })
        })
        .catch(() => json(res, 400, { error: 'Bad request' }))
    }
    if (url === '/api/demo/stats' || url === '/api/demo/feedback.csv') {
      // Only for the owner: on this machine, or with the STATS_KEY on a deployment (statsKey.ts: in a
      // header, or the sign-in form; in the address for one more release, with a warning).
      const query = new URL(req.url ?? '/', 'http://local').searchParams
      const local = fromThisMachine(req)
      return void (async () => {
        const access = await statsAccess(req, query, keys.statsKey)
        if (!local && !access.ok) {
          // Not set up on this deployment: nothing here.
          if (!keys.statsKey) return next()
          const browser = url === '/api/demo/stats' && String(req.headers.accept ?? '').includes('text/html')
          // A key was given and it is wrong (or the sign-in has run out): said so, clearly, never a bare 404.
          if (access.refused) {
            res.setHeader('Cache-Control', 'no-store')
            return browser ? signInPage(res, randomBytes(16).toString('base64'), 401, WRONG_KEY) : json(res, 401, { error: WRONG_KEY })
          }
          // A browser with no key is given the sign-in form; anything else sees nothing here.
          if (browser && req.method !== 'POST') return signInPage(res, randomBytes(16).toString('base64'))
          return next()
        }
        if (access.via === 'url') warnUrlKey()
        // The form was filled in: the cookie stands in for the key from here on, and the page opens without it.
        if (access.form && keys.statsKey) {
          res.statusCode = 303
          res.setHeader('Set-Cookie', statsCookie(req, keys.statsKey))
          res.setHeader('Location', '/api/demo/stats')
          res.setHeader('Cache-Control', 'no-store')
          return void res.end()
        }
        // ?live=1 on this machine shows the live site's. The key is only carried in the page's links when it came in the address.
        const view = { ...viewOf(query, query.get('live') === '1' ? 'demo' : spaceOf(req), local), key: access.inUrl ?? '' }
        res.setHeader('Cache-Control', 'no-store')
        res.setHeader('X-Robots-Tag', 'noindex')
        if (url === '/api/demo/feedback.csv') {
          return void feedbackStore
            .list(view.space, 2000)
            .then((all) => {
              // The period shown on the page (?days=…), or all 12 months without it.
              const rows = query.has('days') ? all.filter((r) => r.at >= periodStart(view.days)) : all
              res.statusCode = 200
              res.setHeader('Content-Type', 'text/csv; charset=utf-8')
              res.setHeader('Content-Disposition', `attachment; filename="assisa-demo-feedback-${new Date().toISOString().slice(0, 10)}.csv"`)
              res.end(feedbackCsv(rows))
            })
            .catch(fail(res))
        }
        const html = String(req.headers.accept ?? '').includes('text/html')
        // Only the page's own script runs (by its nonce), it may ask only this server for the numbers,
        // and nothing is loaded from elsewhere: what people wrote can't do anything there.
        const page = (body: (nonce: string) => string) => {
          const nonce = randomBytes(16).toString('base64')
          res.statusCode = 200
          res.setHeader('Content-Type', 'text/html; charset=utf-8')
          res.setHeader('Content-Security-Policy', `default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${nonce}'; connect-src 'self'; img-src data:; form-action 'none'; base-uri 'none'`)
          res.end(body(nonce))
        }
        // In the browser the page opens at once, with a skeleton of each section; it then asks for the
        // sections (?parts=1). ?static=1 draws it all on the server (for a browser without scripts).
        if (html && query.get('static') !== '1' && query.get('parts') !== '1') return page((nonce) => loadingPage(view, nonce))
        // Twice the period: this one, and the one before it for the changes.
        // What a conversation costs: practice numbers in practice mode, kept apart from the real ones.
        const capPerDay = keys.guestUnlimited ? undefined : (keys.guestDailyLimit ?? 500)
        // Forms read: if the store can't be reached, the rest of the page still shows.
        const formsRead = formUsage.summary(view.space).catch(() => undefined)
        return void Promise.all([demoStats(counters, view.space, Date.now(), view.days * 2), feedbackStore.list(view.space, 2000), costStore.summary(view.space, !!keys.mock), formsRead])
          .then(([stats, feedback, costSummary, formsSummary]) => {
            const costs = costReport(costSummary, capPerDay)
            const forms = formsSummary && formUsageReport(formsSummary, view.days)
            if (query.get('parts') === '1') return json(res, 200, dashboardParts(stats, feedback, view, Date.now(), costs, forms))
            if (!html) return json(res, 200, { ...stats, feedback, costs, forms })
            page((nonce) => statsPage(stats, feedback, view, nonce, Date.now(), costs, forms))
          })
          .catch(fail(res))
      })().catch(fail(res))
    }
    // Guests ("Try the demo") are capped per visitor and per day, before any paid call; anyone else
    // is the staff console, which needs a staff session (or, without staff accounts, the passcode).
    const service: GuestService | undefined = url === '/api/understand' || url === '/api/converse' ? 'understand' : url === '/api/tts' ? 'tts' : url === '/api/stt' ? 'stt' : undefined
    if (!service) return next()
    void (async () => {
      // A guest is whoever says so and can't prove otherwise: a valid staff session (or the right
      // passcode) always wins over the guest marker, so the bank's own tablet is never treated as
      // a demo visitor (bankPrivacy.ts).
      const guest = req.headers['x-assisa-guest'] === '1' && !(await provenStaff(keys, counters, req))
      if (guest && !guestDemoOpen(keys)) return json(res, 403, { error: DEMO_OFF, status: 403, detail: DEMO_OFF })
      if (!guest && !(await staffAllowed(keys, counters, req))) {
        const why = keys.staff ? 'Staff sign-in needed' : 'Staff passcode needed'
        return json(res, 401, { error: why, status: 401, detail: why })
      }
      if (guest && !keys.guestUnlimited) {
        if (!(await guestAllowed(service, visitorOf(req), keys.guestDailyLimit ?? 500))) {
          console.info(`[guest] ${service} limit reached`)
          return json(res, 429, { error: 'Guest limit reached', status: 429, detail: 'Guest limit reached' })
        }
      }
      // Bank Privacy Mode (bankPrivacy.ts): this is the bank's own session, on a deployment where a
      // customer's words and details stay on the device and this server.
      const privacy = bankPrivacy(keys) && !guest
      // Listening happens on the device. A recording sent here all the same is not read, and not
      // passed on to anyone.
      if (privacy && url === '/api/stt') {
        req.resume()
        return json(res, 403, { error: 'Bank Privacy Mode: listening happens on the device', status: 403, detail: ON_DEVICE })
      }
      // A guest's paid calls are added to their demo's cost (numbers only; see costs.ts).
      const guestDemo = guest ? req.headers['x-assisa-demo'] : undefined
      const noteCost = costNoter(costStore, spaceOf(req), !!keys.mock, guestDemo, url === '/api/understand' ? 'understanding' : url === '/api/tts' ? 'speaking' : 'listening')
      if (url === '/api/converse') {
        if (req.method !== 'POST') return json(res, 405, { error: 'POST only' })
        // Only Bank Privacy Mode's path, and only while it is on: elsewhere understanding does this.
        if (!privacy || !repliesOn(keys)) {
          req.resume()
          return json(res, 403, { error: 'Not available here', status: 403, detail: ON_DEVICE })
        }
        return converseMessage({ key: keys.openai, model: keys.understandModel || DEFAULT_UNDERSTAND_MODEL, mock: !!keys.mock, signKey: signingKey(keys), onUsage: noteCost }, req, res)
      }
      if (url === '/api/understand') {
        if (req.method !== 'POST') return json(res, 405, { error: 'POST only' })
        // Bank Privacy Mode: the understanding model is off. What the customer said is not read
        // here and not passed on, redacted or not; Assisa's own rules read it, on the device.
        if (privacy) {
          req.resume()
          return json(res, 403, { error: 'Bank Privacy Mode: Assisa’s own rules understand, on the device', status: 403, detail: ON_DEVICE })
        }
        return understandMessage(keys.openai, keys.understandModel || DEFAULT_UNDERSTAND_MODEL, !!keys.mock, req, res, noteCost)
      }
      if (req.method !== 'POST' && !(url === '/api/tts' && req.method === 'GET')) return json(res, 405, { error: 'POST only' })
      return url === '/api/tts' ? tts(keys, guest, req, res, noteCost, privacy ? publishedForms : undefined) : stt(keys, req, res, noteCost)
    })().catch(fail(res))
  }
  return handler
}

/** Vite plugin: serves the API from the dev and preview servers. */
export function voiceProxy(keys: VoiceKeys): Plugin {
  const handler = apiHandler(keys)
  return {
    name: 'assisa-voice',
    configureServer: (server) => void server.middlewares.use(handler),
    configurePreviewServer: (server) => void server.middlewares.use(handler),
  }
}
