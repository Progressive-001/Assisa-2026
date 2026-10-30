# @assista/staff-app: Staff application prototype

**Status: clickable prototype (30 Oct 2026).** One complete assisted complaint flow, with
**synthetic data, a mock bank system and mock sign-in only.** It shows how the product works
and makes it easy to demo. It is not ready for real customers.

```bash
# from the repo root
npm install
npm run dev:staff-app       # http://localhost:5174
npm run build:staff-app
```

## The flow: one screen, one conversation (PRD v1.2 §8 and §11)

The customer talks with the **Assisa assistant** on the left (light, large text). Staff watch the
form fill in on the right (dark) and can step in at any time.

1. **Greeting and notice.** "Good morning, and welcome. I'm Assisa…" The assistant explains what it
   does and what never to share, then asks: speak, type, or have staff type. The customer can also
   choose the paper form.
2. **Name.** "May I have your name, please?" Then "Good morning, Emmanuel. It's a pleasure to help you
   today." (morning, afternoon or evening by the clock). Titles are respected: "Mrs Okafor".
3. **Identity.** Staff run the bank's own check (simulated). Assisa never asks for a BVN or NIN.
4. **"How can I help you today?"** The customer explains in their own words. The assistant is
   sympathetic, fills what it understood, then asks politely, **one question at a time**, for what's
   missing (including a phone number and account number), and checks anything it's unsure of
   ("Just to be sure: you said Monday. Do you mean Mon 26 Oct?"). Anything the customer already
   mentioned, like their phone number, isn't asked again. Staff can fill a gap; the assistant moves on.
5. **Read-back.** The assistant reads the complaint back as a card. The customer says yes, or says what
   to change ("the amount is 45,000"). If staff change a critical detail after confirmation, the
   assistant reads it back again.
6. **Staff review and send.** Staff check the form and can edit anything; changing a critical detail
   sends it back to the customer to confirm. Then: mock bank system or printable form. The assistant tells the customer the reference only
   once the bank has acknowledged it, or once staff record it from the paper process.

### The form

Staff watch the bank's **complaint form** fill in live, laid out like the paper original in the
sections Nigerian banks and the CBN ask for: A. customer details (name, account number, phone, email,
home address), B. complaint details (tick boxes for what happened and where, date, amount, transaction
reference, the customer's own words), C. what the customer wants, D. declaration, and "for bank use".
Staff click any box to correct it. The printout is the same form on one A4 page
(`ui/organisms/ComplaintForm.tsx`).

### Other requests

If the customer asks for something that isn't a transaction complaint (renewing a card, opening an
account, a statement, updating details, a PIN reset, a loan), the assistant says so kindly, offers to
help with a complaint instead, and otherwise hands over to staff, who see what the customer wanted.
If an answer isn't understood twice, it stops repeating itself and offers the buttons or staff help.

### The assistant (free, no AI service)

`features/assistant/agent.ts` is an on-device conversation engine: no API key, no server, no cost. It understands
amounts ("₦50,000", "50k", "fifty thousand naira"), dates ("yesterday", "last Monday", "3 October"),
places, and what the customer wants, and it never invents a value. Every message is redacted
**before** anything reads it. It returns a `Turn` (what to say, what changed), so a real AI service
can replace `respond()` later without changing the screens.

### Voice

Chosen in **Voice settings** (chat header), which also shows exactly which voice is speaking.
Remembered on the laptop.

| | Default | Alternatives |
|---|---|---|
| **Speaking** | **Premium human voice (Google Gemini 3.8 Flash TTS)**: warm and expressive. Each message gets a delivery note from its content (`features/voice/tone.ts`): sympathetic for problems, welcoming for greetings, reassuring for good news, attentive for checks. Six voices; "Sulafat" (warm) by default. Streams, so a message starts in about 3–4 s (covered by the typing dots), and upcoming messages are prepared while earlier ones play. Lines with no personal details are kept on the laptop and play instantly next time. | **Natural voice from this browser**: instant, no download; in **Microsoft Edge** includes Nigerian English voices (Ezinne, Abeo). Also the automatic fallback. **Private voice on this laptop (Kokoro)**: opt-in, needs a strong graphics card. |
| **Listening** | **Browser listening**: most accurate for Nigerian English, fastest. Audio goes to Google (Chrome) or Microsoft (Edge). | **Private listening (Whisper)**: on the laptop, a little slower. |

**Setting up the premium voice:** put a Gemini API key (from https://aistudio.google.com/apikey) in
`apps/staff-app/.env.local` as `GEMINI_API_KEY=…` (see `.env.example`; the file is git-ignored) and
restart the app. The key is read only by the small server endpoint in `server/ttsProxy.ts`
(`/api/tts`), which runs inside the dev and preview servers; it never reaches the browser.

**Careful:** on Google's free tier, what is sent may be used to improve Google's products, so demos use
made-up details only. No Gemini voice has a Nigerian accent yet. If the premium voice fails, is slow
to start (over 9 s) or its free allowance runs out, the browser voice says that message instead.

Numbers are read the way people say them (phone and account numbers digit by digit in groups) and
emails as "ada at gmail dot com" (`features/voice/speakable.ts`). Works in **Edge or Chrome on
`localhost`**. Production hosting must provide the `/api/tts` endpoint in the real backend and send the
cross-origin-isolation headers in `vite.config.ts`. A pilot still needs a bank-approved speech service
(PRD v1.2 §9).

## Rules it demonstrates

- **Honest status:**
  - Submitted only after the bank system acknowledges the request, or after staff record the bank's reference for a printed form.
  - No reply means it stays **Pending**.
  - Unreachable means **Failed**: not sent, and safe to retry with the same request key, so it is never duplicated.
- **Sandbox references** start with `SBX-`, so they can't be mistaken for real bank references.
- **Where each value came from** is shown on every field: customer said, AI inferred (with a confidence score), or staff entered.
- **Nothing is invented.** Missing values are asked for. A low-confidence critical value must be checked with the customer before the request can move on.
- **Nothing is stored in the browser.**
  - All state is in memory only: no localStorage and nothing in the URL.
  - Signing out, or 10 minutes without activity, clears everything. A warning appears 1 minute before.
- **Voice is shown but switched off** until a speech service is approved for customer data.
- **The printed form:**
  - fits one A4 page;
  - the signature line stays blank;
  - the footer reads "Prepared with Assisa · confirmed by customer".

## Code map

Feature code lives in `features/`; what the screen shows lives in `ui/`, in atomic-design layers.

| Path | What it is |
|---|---|
| `app/App.tsx`, `app/store/` | Screen switching; in-memory state, audit trail, branch scoping, inactivity timeout. |
| `data/workflow.ts` | The one workflow: fields, follow-up questions, which are critical. Also the demo staff and sample phrases. |
| `features/assistant/agent.ts` | The assistant: greeting, questions, checks, read-back, corrections, other services. Returns a `Turn`, so a real AI service can replace it without touching the screens. |
| `features/assistant/understand.ts` | Reads amounts, dates, phone and account numbers, emails and addresses from words. `redact()` runs first. |
| `features/voice/` | `useVoice.ts` (one hook for speaking and listening), `settings.ts`, `tone.ts` (delivery notes), `speakable.ts`, `tts/` (Gemini premium voice, browser voice, Kokoro worker, audio player), `stt/` (browser listening, microphone recorder, Whisper worker). |
| `server/ttsProxy.ts` | The `/api/tts` endpoint that holds the Gemini key and streams audio to the browser. |
| `features/request/` | `requestOps.ts` (applying a turn, confirmation rules), `fields.ts` (display, needs-check, blockers). |
| `features/bank/mockBank.ts` | Mock bank system with idempotency keys. |
| `ui/atoms/` | `StatusBadge`, `FieldInput`. |
| `ui/molecules/` | `EditField`, `FieldList`. |
| `ui/organisms/` | `Shell` (page frame), `ChatPanel`, `VoiceSettings`, `StaffPanel`, `ComplaintForm` (live and print), `SendPanel`, `PrintSheet`, `RequestTable`. |
| `ui/screens/` | Login, Dashboard, Requests, Request (the assisted request), RequestDetail. |
| `styles/index.css` | All styles, on the design-system tokens. |

## Before real use

The PRD's conditions still apply:
- the bank's sign-in and approved notice wording;
- an approved speech service before voice is switched on;
- a real backend over a documented REST contract, never a direct database connection;
- the bank's chosen way of receiving requests;
- a security and privacy review.
