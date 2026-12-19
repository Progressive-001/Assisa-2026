# @assisa/staff-app: Staff application prototype

**Status: clickable prototype (30 Oct 2026).** One complete assisted complaint flow, with
**synthetic data and a mock bank system only**, and a pilot staff sign-in (see Staff sign-in). It shows how the product works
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

1. **Greeting.** One message: "Good afternoon. I'm Assisa, the bank's digital assistant, and I'm here
   to make this easier. You can speak, type, or have a staff member help. How would you like to
   continue?" (Morning, afternoon or evening by the clock.) The customer can also choose the paper form.
2. **Safety notice, then name.** "Before we begin, never share your PIN, password, OTP, BVN or NIN
   with me. If the bank needs to confirm who you are, the staff member will do it securely." Then
   "May I know your name, please?" and "Nice to meet you, Emmanuel." Titles are respected: "Mrs Okafor".
3. **Identity.** Staff run the bank's own check (simulated). Assisa never asks for a BVN or NIN.
4. **"What can I help you with today?"** The customer explains in their own words. The assistant is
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

### Cutting in and correcting, like with a person

The customer can put something right at any moment, not only at the read-back: during the identity
check, while telling their story, or while another question is being asked. "No, my name is Emmanuel
Oyerinde Oluwatosin", "sorry, it's Oluwatosin, not Tosin", "it's R, not Y", "wait, I made a mistake,
the amount is 45,000". Assisa fixes that detail ("Sorry about that. I've changed your name to …") and
carries on where she was. If they only say a detail is wrong, she asks for the right one; if a
spelled letter appears more than once, she asks for the whole detail rather than guess. Only details
already given can be corrected, so a story that starts with "No, I didn't make this transfer" stays a
story (`correctionIn` in `features/assistant/agent.ts`). A customer who skipped an optional detail can
change their mind later ("I have an email address after all", "you're mistaken, I'd like to fill in my
email"): Assisa apologises, asks for it, then carries on. An answer that is clearly about something
else ("I have an email address" when asked for a home address) is never saved as that answer.

Every message is checked against what it says, not just where the chat is. A detail stated outright
("my name is …", "my phone number is …", "my account number is …", "my email is …", "I live at …")
is compared with what Assisa has: different means she corrects it, missing means she notes it, the
same means nothing changes. This works at any step, even with no "no" or "wrong", and with several
details in one sentence. Only what's left is taken as the story, and only if it reads like one
(money, a transfer, a card, a debit…): "My name is Oyebamide Boluwatife Ezekiel" or "Hello" during
the story is never written into the form as the complaint (`statedDetails`, `looksLikeStory`).

With OpenAI (or private) listening, the microphone stays open while Assisa talks, so the customer can
**cut in by voice**: she stops mid-sentence, shows the rest as text, and listens. While she is talking,
it takes about a quarter of a second of clear speech, louder than her own voice from the speakers, to
count as cutting in (`stt/micRecorder.ts`). Typing, tapping an answer or the microphone also cuts in.

### Understanding what the customer says: AI, checked by rules

With **Full understanding** on (the default when OpenAI is set up; Voice settings → "How Assisa
understands"), an OpenAI text model (`gpt-5.4-mini`, `OPENAI_UNDERSTAND_MODEL` to change it) reads each
customer message with the conversation's context: the question being asked, Assisa's last lines,
the details she has and the story so far. It says what the message means: an answer, a correction,
a detail they now want to give, their story (and a tidied, fuller version of it in their own words),
a "no, I don't have one", a yes or no, or a request for another service. It understands Nigerian
English and Pidgin and messy speech-to-text.

**Off-script moments, like with a person.** When the customer doesn't simply answer ("yes, I have
it", "why do you need my address?", "I don't understand", a greeting, an aside), the AI also suggests
what Assisa should say: a short, warm reply to what they meant, leading back to the question.
Assisa says it only if it passes her safety checks (no PIN, password, OTP, BVN, NIN or card talk, no
numbers, links or promises; `safeReply`), and her rules still decide what happens next. Without
the AI, the rules handle "yes, I have it" ("Great. Please read it out to me"), and someone who
doesn't understand is asked again in simpler words (`askFor` and `simpler` on each field in
`data/workflow.ts`); after two misses she offers the buttons or the staff member.

It only interprets values. Assisa's engine checks every value it returns with the same readers as typed
answers, and the value must really be in what the customer said (or, for a spelling fix, close to
what she had): an invented amount, name or number is refused. Assisa still writes every reply.
If the AI is unsure, switched off, offline, out of credit or slow (8 s), her own rules (below) do
the understanding, as before. The customer's message shows at once, with Assisa "typing" while the
AI reads it. Private details are removed in the browser before the text is sent, and again on the
server before it goes to the model (below, "Privacy and evidence safeguards"); requests use
`store: false`; the server logs only timings and token counts (`server/understand.ts`,
`/api/understand`). Cost:
roughly 1 to 4 US cents a conversation with `gpt-5.4-mini` (less with `gpt-5.4-nano`).

### The assistant's own rules (free, on the laptop)

`features/assistant/agent.ts` is an on-device conversation engine: no API key, no server, no cost. It understands
amounts ("₦50,000", "50k", "fifty thousand naira"), dates ("yesterday", "last Monday", "3 October"),
places, and what the customer wants, and it never invents a value. Every message is redacted
**before** anything reads it. It returns a `Turn` (what to say, what changed), so a real AI service
can replace `respond()` later without changing the screens.

### Voice

Set in **Voice settings** (chat header), remembered on the laptop.

| | Default | Alternatives |
|---|---|---|
| **Speaking** | **OpenAI voice** (`gpt-realtime-2.1-mini`, through OpenAI's Realtime API; `server/realtimeSpeech.ts`): told that every message is a line to read aloud word for word, not a conversation to join. If it can't start, the older `gpt-4o-mini-tts` says the line instead, until OpenAI shuts it down on 6 January 2027. Every speaking instruction is in one file, `features/voice/instructions.ts` (bump `VOICE_VERSION` in `tts/clipId.ts` when it changes). Each message gets a delivery note from its content (sympathetic for problems, welcoming for greetings, reassuring for good news, attentive for checks), plus a standing direction: an experienced customer-care officer talking face to face across the counter, relaxed and kind, with a smile in the voice, natural breaths and pauses, slowing a little for amounts, dates and numbers, in warm Nigerian English. Assisa's lines are written to be spoken: short, with contractions and natural acknowledgements ("Okay", "Alright", "Sorry about that"). Voice "marin" by default (OpenAI's recommended best quality). Paid per use, roughly a few US cents a conversation. | **Google Gemini voice**: warm and expressive, but its free tier allows only a few messages a day; the server works through four Gemini models as allowances run out. |
| **Listening** | **OpenAI listening** (`gpt-transcribe`): records one answer (stops when the customer pauses), sends it as a short WAV with hints for local words (naira, POS, BVN, Ikoyi…). About half a US cent a minute. | **Browser listening** (free; audio goes to Google or Microsoft), **private listening** with Whisper (on the laptop, slower). |

**Every line is said.** Reading aloud is the product: a customer who can't read the screen hears
every line Assisa shows, at the kiosk and in the demo (`/try`) alike.

- **A slow voice is waited for, never given up on.** A screen's lines are fetched together and said
  in order. A line that doesn't come is asked for again; if it still doesn't come, the words are
  on the screen. The browser's built-in voice is never used: Assisa has one voice, hers. (The choice
  screens used to give up after about six seconds and stay silent.)
- **A noise doesn't make her start again.** When a voice starts while she talks, she holds her
  breath exactly where she is (the speaker is paused, nothing is thrown away). If it was only a noise
  she carries on from the same word. (She used to stop and say the whole line again.)
- **A cut-in drops only her question.** When the customer really speaks over her, or taps to speak,
  she stops. The one line left unsaid is her question, because they have answered it. Anything else
  she had to tell them, the safety notice included, is said once they have spoken
  (`features/voice/cutIn.ts`).
- **The screen waits for her.** After the customer confirms, the kiosk moves to the next screen a few
  seconds after her last word, and the demo starts its count to the bank's side then, never while
  she is still speaking. A voice that can't finish holds the kiosk for a minute and a half at most.
- **One voice never cuts another.** The conversation and the screens read aloud share one speaker
  (`features/voice/tts/player.ts`): each stops only its own sound, and waits for the other to finish.
- **A dropped connection is picked up.** If the line's sound stops arriving after she has begun, the
  line is asked for again and played from where it stopped (half a second is said again at the join).
- **Sound the browser is holding isn't counted as said.** A browser holds a page's sound until the
  customer first taps; a line waits for that, and the sound starts again at the next tap if the
  device paused it.

**A missed answer is never silence.** When the customer speaks and it doesn't get through, she
says so aloud and listens again; a notice on the screen is no use to someone who can't read it. The
same at the kiosk and in the demo (`/try`). The rules are in `features/voice/missed.ts`.

- **A blip on the line doesn't cost the answer.** The recording is sent again, once, if the listening
  service fails or goes quiet (given up on after about ten seconds for a short answer; longer for a
  long one). The customer doesn't repeat themselves (`features/voice/stt/askTwice.ts`).
- **A failed request is not a blocked microphone.** It used to be shown as one, and she never
  listened again in that conversation. Only the browser refusing the microphone counts as blocked.
- **Words lost on the way: she says so at once.** "Sorry, I didn't catch that clearly. Could you say
  it again, please?", then she listens. A second time she offers typing (or the staff member). After
  that she doesn't repeat herself at every miss.
- **A voice with no words** (often a noise) is listened past once; the second time in a row she says
  she didn't catch it. The same for a word or two she doubted: dropped quietly once, never twice.
- **The service refuses** (the demo's hourly limit of 30 listens for a visitor, no credit, not set
  up): she says she didn't catch it, and the browser's listening stands in. It listens on after a
  quiet spell, as the main one does (it used to close after one). A refusal that lasts rests the
  service for half an hour, a busy moment for two minutes: each time the rest ends, one answer is
  risked to find out whether it is back.
- **Nothing can listen at all:** she says "I can't hear you just now. Please type your answer below,
  or the staff member can help you", once.
- **A tap on the microphone is trusted.** After a tap, the voice at the screen is taken as the
  customer's even if it is much softer than the voice she learned, or sounds different (passed on
  in doubt, so the words still have to answer her question). Noise and her own echo are still left
  out (`focus/turn.ts`, `sure`).
- **A customer who is speaking is at the screen:** their voice counts as activity, so the kiosk
  doesn't ask "are you still there?" in the middle of a long answer.

**Nigerian names, emails and Pidgin.** `features/language/nigerian.ts` holds the sound rules of
Yorùbá, Igbo and Hausa (pure vowels; ẹ, ọ, ṣ; letter pairs like ch, gb, kp, nw; Hausa c = "ch";
a syllabic n/m) and turns a name into a respelling for the voice ("Oyerinde" → "oh-yeh-reen-deh",
"Chukwuemeka" → "choo-kwoo-eh-meh-kah"), so it says names the Nigerian way. Listening is told what is
coming (an email, a phone number, a name…), gets the customer's name and common Nigerian names as
hints, and waits through longer pauses while details are spelled out. The email reader understands
"at", "at the rate", "dot", "full stop", "underscore", "dash", spelled letters and digits said as
words. Common Nigerian Pidgin phrases are understood ("dem remove my money", "e no reach", "na so",
"no be so", "I no get").

**No fallback voice.** If the chosen voice can't speak (not set up, offline, no credit or allowance
left), Assisa's messages appear as text at once and the chat says why. If OpenAI listening refuses,
the browser's listening stands in.

**Saving credit.** Messages stream, so speech starts quickly; upcoming messages are prepared while
earlier ones play; standard lines with no personal details (greeting, questions) are kept on the
laptop and never paid for twice. Automated tests run against a separate practice-mode server with no keys, and **practice mode**
(`VOICE_MOCK=1`) answers every voice and listening call with a stand-in, so testing spends nothing.

**Setting up.** Put the keys in `apps/staff-app/.env.local` (git-ignored; see `.env.example`):
`OPENAI_API_KEY=sk-…` and optionally `GEMINI_API_KEY=…`, then restart the app. They are read only by
the server endpoints in `server/voiceProxy.ts` (`/api/voice/status`, `/api/tts`, `/api/stt`), inside
the dev and preview servers; they never reach the browser. OpenAI doesn't train on API data by
default (it keeps it up to 30 days for abuse checks). `OPENAI_SPEECH=speech` makes Assisa speak with
the older `gpt-4o-mini-tts` instead of the realtime model; it stops working when OpenAI shuts that
model down on 6 January 2027.

**The Gemini voice is for the demo only** (`GEMINI_STAFF_VOICE`). It runs on Google's free
allowance, and what Google may do with the text sent on that allowance isn't confirmed. So a
signed-in session's lines (staff, the branch kiosk, the passcode, the console on this machine) are
never sent to Gemini: if one asks for it, OpenAI says the line instead, and with staff accounts the
console doesn't offer the Gemini voice to whoever is signed in. "Try the demo" visitors, whose
details are made up, get it as before, and practice mode sends nothing anywhere. Set
`GEMINI_STAFF_VOICE=on` only once the bank has agreed to Google's terms (or the key is on a paid
plan with a data agreement); anything else, or leaving it out, keeps it off. Tests:
`tests/server/geminiVoice.test.ts`.

**Assisa's voice (OpenAI).** One place: `server/voiceProfile.ts` holds the voices and Assisa's
speaking profile (the realtime model and its voices are in `server/realtimeSpeech.ts`) (warm, calm Nigerian English, never exaggerated; a measured pace; names,
amounts and numbers said slowly and exactly as written). It shapes delivery only: what Assisa says
comes from the same conversation engine for OpenAI and Gemini. Change the profile there and bump
`CACHE` in `features/voice/tts/cloudTts.ts`. If OpenAI refuses a voice (Gleam isn't on its
documented speech-voice list; it may be a GPT-Live voice), the line is said in Marin and the app is
told, so Assisa never goes silent.

**Comparing voices.** Voice settings → **Compare voices…** (staff only): the same eight lines
(greeting, empathy, clarification, amount, correction, reassurance, names/dates/numbers, final
confirmation) in Marin, Cedar, Gleam, Coral, Sage and Verse, played exactly as in a conversation,
with the time to first sound and a 1-to-5 scorecard (naturalness, warmth, Nigerian English clarity,
pronunciation, pacing, empathy, numbers, consistency, interruptions, overall). Credit is spent only
when someone presses play (about 1 US cent per voice for all eight lines); each line is then kept
on the laptop. **Use** makes a voice Assisa's; **Copy the scores** gives a table to share.

Production needs the same endpoints in the real backend, and the cross-origin-isolation headers in
`vite.config.ts` (used by private listening). A pilot still needs a bank-approved speech service (PRD
v1.2 §9). Numbers are read the way people say them and emails as "ada at gmail dot com"
(`features/voice/speakable.ts`): "ends in 2465" is said "2 4 6 5", and references like RF678910NX45 letter by letter and digit by digit.

## Guest mode: "Try the demo"

The public site's **Try the demo** opens `/try` in this app: the **branch kiosk in demo
mode**, with no staff sign-in and no "Start the kiosk". A visitor plays a bank customer at the kiosk,
then steps behind the counter as the bank's staff member, so they see both sides of the product.

- **Welcome:** the kiosk's own welcome, marked as a demo, with the "made-up details only" privacy
  line. The screen is in one language at a time, with **one way to start, in that language** ("Start
  in English", then "Make we start for Pidgin" when it turns), and a small switch to choose a language
  without waiting. Assisa says her welcome in English, then in Pidgin, **from recordings that ship
  with the app** (see "Recordings that ship with the app"), so it costs nothing to hear.
- **Addresses and Back:** every form the visitor opens gets a browser history entry, so Back returns to
  the welcome. The example account opening form is named in the address (`/try?form=sample-account-opening-v1`),
  so a reload brings it back (blank, in the chosen language) and Forward reopens it. Other forms (the
  complaint with its situation, a visitor's own upload) cannot be rebuilt from an ID, so their address
  stays `/try` and a reload shows the welcome. Only the form's ID is ever in the address. A reload of a
  form still being filled is the same demo, not a new one; a finished form, or one reached again with
  Back or Forward, is a new demo (`features/guest/formAddress.ts`). The branch
  kiosk (`/kiosk`) has none of this: a reload there goes back to the welcome on purpose.
- **Situations:** Assisa's first question is which made-up situation to play: a transfer that didn't
  arrive, a double charge, an ATM that kept the cash, money they don't recognise, or their own words
  (`features/guest/scenarios.ts`). Read aloud and sayable, like the kiosk's other choices. The
  situation's story and details show in the thread; while they talk, the detail Assisa asks for is
  one tap above the typing box.
- **The conversation and case** run exactly as at the kiosk: the form fills in, the read-back, then
  Assisa looks into it (only "ready at the desk" for the customer until the ID is checked), and says
  the bank she checks is a pretend one.
- **"Now see what the bank sees":** a refund waiting for a person turns to the staff view by itself;
  a case she finished alone offers it. There the visitor checks the ID ("Verified (example)"), sees
  her checks, the bank's rule and the audit trail, and approves the refund or chooses "I'll handle
  it" (the guest route: nothing is saved). Back at the kiosk, Assisa tells the customer, aloud.
- **The end:** the feedback question (step 1 of 2), then the result with the ticket, and **Get
  started with Assisa** (a short onboarding, `features/guest/onboarding.ts`).
- **Limits:** two demos per visitor, announced as such on the kiosk (a pill reading "2 free demos"
  before they start, then "1½ of 2 left" with a bar that shortens) — 25 answers, the paid work of two
  full runs (a full one measures 12 customer messages) — and no clock. It used to stop at 5 minutes, which ended conversations that were going
  fine: a full demo takes about 7.7 minutes, so a slow reader, someone spelling a name, or a phone in a
  loud room was cut off mid-form. Only a tab left untouched for 20 minutes is reclaimed. On the test
  dashboard, `Ran out of time` now means exactly that: the tab was idle, never that a visitor was slow.
  And the server's guest caps on every paid request:
  each visitor gets 40 understanding, 120 voice and 30 listening calls an hour, and all guests together
  `GUEST_DAILY_LIMIT` calls a day (default 500), plus daily caps on looking into cases and deciding
  them (`server/guestLimits.ts`, `server/cases.ts`). Over a cap, Assisa carries on with her own rules.
- **Counts:** the demo's steps (hello, explain, check, done) go to `/api/demo/step`; the kiosk's
  visit counts (`/api/kiosk/event`) never include the demo. The kiosk (`/kiosk`) has one design, one
  conversation with Assisa (`ui/screens/KioskB.tsx`); an earlier design with separate screens
  ("Design A") was tried beside it and retired, and its addresses `/kiosk/a` and `/kiosk/b` still
  open the kiosk.
- Code: `ui/screens/KioskDemo.tsx`, `ui/screens/KioskB.tsx` (`demo`), `features/guest/kioskDemo.ts`,
  `ui/organisms/DemoBankView.tsx`, `ui/organisms/DemoEnd.tsx`.

## Staff sign-in

For an early pilot, staff sign in with their **work email and a password**, for the bank's own email
domains only. The bank's single sign-in (SSO or Active Directory, with its roles) replaces this later
(PRD v1.2 §8, §11). Accounts are given out by the Assisa team; nobody registers themselves.

- **Roles:** `staff` see their own branch's requests; `manager` see every branch's (with a Branch
  column). The rule is in `features/staff/access.ts`, shared by the console and the server.
- **Who may approve a refund, and up to how much:** a `staff` member approves what Assisa prepared
  up to the bank's limit (`APPROVAL_LIMIT_STAFF`, in naira; ₦100,000 until the bank sets its own);
  above it, only a `manager` can. The server decides (`server/cases.ts`), whichever screen or one-tap
  link the decision comes from. The screens don't offer an Approve button that would be refused: they
  say **Needs a manager** and offer **Copy link for a manager**, which opens the case on the
  manager's phone. "I'll handle it" pays nothing, so anyone may. A manager is told why a case has
  come to them ("Above staff limit"), and the record of their approval says so. The demo sign-in has
  a manager too (F. Okafor), so this can be shown. The rule is in `features/case/approvalLimit.ts`.
- **The session** is a signed, httpOnly cookie (HMAC with `STAFF_SESSION_SECRET`; SameSite=Lax;
  Secure everywhere but localhost). It ends after 10 minutes without activity, the console's own
  inactivity timeout, on the server too, and after 12 hours however active. Signing out ends it on
  the server, not just in the browser; so does removing the account or changing its password.
- **Refusals all read the same:** "That email and password don't match", whether the email is unknown,
  outside the bank's domains, or the password is wrong. After 5 wrong tries for one email from one
  address (or 30 from one address), sign-in pauses for 15 minutes. Counts are in the shared counters
  (Upstash when connected).
- **What it guards:** the console's paid services (understanding, voice, listening) and its saved
  requests need a staff session. "Try the demo" stays public, with its guest caps.
- **Without staff accounts** (a laptop, the current demo deployment) nothing changes: the console offers
  the demo sign-in with synthetic staff, labelled **Demo**, behind `STAFF_PASSCODE` when that is set.

**Turning it on** (Vercel → Settings → Environment Variables, then redeploy; or `.env.local` and restart
the dev server). All four are needed; with any missing, nobody can sign in and the log says why:

| Setting | What |
|---|---|
| `STAFF_ACCOUNTS` | The accounts, one line of JSON written by `npm run staff:add` (scrypt hashes, never passwords). |
| `ALLOWED_STAFF_DOMAINS` | The bank's email domains, comma-separated, e.g. `examplebank.com`. |
| `STAFF_SESSION_SECRET` | 32+ random characters, e.g. `openssl rand -base64 48`. |
| `STAFF_SESSION_SECRET_PREVIOUS` | Optional, only while rotating the secret. |

`APPROVAL_LIMIT_STAFF` (optional, with or without staff accounts): the most a staff member may
approve, in naira, e.g. `250000`. `0` means every refund needs a manager. Unset, or not an amount:
₦100,000.

**Adding a staff member** (from the repo root):

```bash
npm run staff:add -- --email a.johnson@examplebank.com --name "A. Johnson" --branch "Ikoyi Branch" --role staff --domains examplebank.com
# asks for the password twice, without showing it; or add --generate for a strong one, shown once
```

It keeps the list in `apps/staff-app/staff-accounts.local.json` (git-ignored; keep it, it's how the
next `staff:add` knows the others) and prints the new `STAFF_ACCOUNTS` line to paste into Vercel.
The same email again updates that person (new branch, role or password; a new password ends their
open sessions).
`npm run staff:add -- --remove a.johnson@examplebank.com` takes someone out. Give each person their
password privately, never by email with the address.

**Rotating the session secret:** set `STAFF_SESSION_SECRET_PREVIOUS` to the current secret and
`STAFF_SESSION_SECRET` to a new one, redeploy, and remove the previous one a day later; nobody is
signed out. If the secret may have leaked, replace it without keeping the old one: everyone signs in
again.

## The console's addresses

Each page of the staff console has its own address, so Back returns to the list, a reload keeps the
staff member's place, and the address of a request can be passed to a colleague (who still signs in,
and sees it only if it is their branch's).

| Address | Page |
|---|---|
| `/` | The dashboard |
| `/requests` | The list (`?show=needs`, `solved`, … keeps the list's view) |
| `/requests/AR-…` | One request |
| `/requests/AR-…/live` | The conversation with the customer, still open |
| `/forms`, `/forms/form-…` | The bank's forms, and one form |

- **Nothing about a customer is in an address.** Only the page, the list's view and a request's or
  form's own ID. What is typed in the search box never goes there, and the tab is named after the kind
  of page ("Request · Assisa Staff"), never the person. Browsers keep addresses in their history.
- **Signing out** (or timing out) returns the address to `/`, so it no longer names a request.
- **A request that isn't there** (another branch's, a discarded draft) says so, with a way back. An
  address that isn't a page opens the dashboard.
- The kiosk (`/kiosk`), the demo (`/try`) and approval links (`/approve/…`) are their own doors.
  The code is `src/app/address.ts`.

## Saved requests and their history

The console's requests are saved on the server, so they survive a refresh, a sign-out and a
restart, with an append-only history of who did what, and when (PRD v1.2 §18). The browser goes
through a small REST API, never to the storage itself (PRD v1.2 §19):

| Call | What it does |
|---|---|
| `GET /api/requests?limit&from` | The requests you may see (your branch's; a manager's: every branch's), newest first, a page at a time (200, or `limit` up to 500), and where they are kept (`storage`: `shared` or `memory`). `next`, when there is one, is where the page after starts: send it back as `from`. |
| `POST /api/requests` `{ request }` | Save a new request (201). The same ID twice: 409. |
| `GET /api/requests/:id` | One request. Another branch's is "not found". |
| `PATCH /api/requests/:id` `{ change, was? }` | Save only the parts that changed; `null` clears an optional one. `was`: for each part, the mark of what the screen thought the server had; a part changed on another screen meanwhile answers 409 `{ stale, fields, request }` and saves nothing (the console merges and sends again). |
| `POST /api/requests/:id/identity` `{ state }` | Record the ID check (`verified`, `not-verified` or `unavailable`) as the signed-in staff member. The server writes the result, its reference, who and when. |
| `DELETE /api/requests/:id` | Discard a draft. Its history stays. |
| `GET /api/requests/:id/export` | A manager at the request's branch: one readable JSON document with everything held on the request (the request as stored, and its history), as a file to save. |
| `POST /api/requests/:id/erase` | A manager at the request's branch: the request is deleted, with every detail of the customer in it. Its history stays. |
| `GET /api/requests/:id/audit` | Its history: `{ at, requestId, branch, actor: { id, name }, action, fields?, status?, rev?, kiosk? }`, oldest first. |

- **What only the server writes.** A screen can't set these, whatever it sends: the case file; the
  revision (`rev`); who made the request (`makers`: whoever started it, recorded its ID check or
  changed its details; none of them may approve its refund); "from the kiosk" (`channel`, `kiosk`:
  only a form started by the kiosk's own session); the ID check's result, reference, who and when;
  the name on each audit line (whoever is signed in), with who saved it and when. A status only moves
  forward, so nothing that was sent or printed goes back to a draft or is discarded, and a saved
  audit line is never changed or dropped.
- **No lost updates.** Each save is written only if the request is still at the revision it was
  made from (in Upstash, one script: `assisa:requests:<id>:rev`); otherwise it is redone on top of
  what was saved meanwhile. "This case is being decided" is a lock in Upstash (`assisa:lock:…`), so
  every copy of the server sees it; in memory without Upstash.
- **No bank system connected.** No real bank system is wired in yet. A signed-in staff member's
  request is then never looked into, and its refund never approved, with the pretend bank: both are
  refused, and `GET /api/voice/status` leaves out `bank: { connected: true }`. The pretend bank is
  only for "Try the demo" (guests, nothing stored) and practice mode (`VOICE_MOCK=1`).
- **The kiosk's tablet** signs in to a limited session: it can start a form and save, read and look
  into the form it started (for two hours at most), and nothing else. It never lists or opens the
  branch's requests, approves, declines, or changes the bank's forms.

- **Where they are kept.** In Upstash Redis when it is connected (the same settings as the demo's
  limits: see `.env.example` and `docs/DEPLOY_VERCEL.md`): `assisa:requests:<id>` (the request, as
  JSON), `assisa:requests:index` (a sorted set by when each was started) and `assisa:requests:<id>:audit` (the history, a list that is only ever
  appended to). A request and its history line are written in one transaction. Without Upstash
  (a laptop, tests) they are kept in the server's memory, and the console says so ("Kept until the
  server restarts").
- **A branch's list is its own.** Each branch has its own index (`assisa:requests:branch:<branch>`,
  a sorted set by when each request was started), so its staff reach every one of their requests,
  however many newer ones other branches have (the list used to be the newest 500 of every branch,
  filtered after). It comes a page at a time, newest first; the page after starts at a mark the
  server gives (`next`), so a request started while someone pages through is never shown twice and
  none is passed over. The Requests screen works on what is loaded (views, counts, search), and
  "Show older requests" under the rows brings the next page. Requests saved before branches had
  their own index are put into one the first time a list is read. Tests:
  `tests/server/requestList.test.ts`, `tests/request/olderRequests.test.ts`.
- **How long they are kept** (`REQUEST_RETENTION_DAYS`, 90 days unless set; whole days, 1 to 3650;
  there is no "for ever"). A request, its revision and its history are deleted that many days after
  the last thing recorded in its history (a save, an ID check, a decision), so a complaint still
  being worked on never disappears from under staff, and a finished one doesn't linger. Every save
  puts that time on all three keys in the same step (`PEXPIREAT`), so Upstash drops them by itself
  when it comes, whether or not anyone opens the console; in memory the same times are kept and
  acted on. A discarded draft's history stays one more period, as the record that it was discarded,
  then goes too. `sweep` (run now and then as the request list is opened, once an hour at most
  across every copy of the server) takes the IDs of requests that have gone out of the index, so no
  list keeps a dangling entry, and on its first run puts a time on every request saved before there
  was a period: one last changed longer ago than the period is deleted there and then. A period made
  shorter applies to what is stored at the next sweep; one made longer applies to requests saved
  from then on. 90 days is a starting point for the bank to change: long enough for a complaint to
  be settled, disputed and looked at again, short enough that Assisa never becomes where customers'
  details pile up (the bank's own complaints system keeps the record it must). Tests:
  `tests/server/retention.test.ts`.
- **A person's right to their data.** A customer may ask what the bank holds on them, and ask for it
  to be deleted. On a request's page a manager at that request's branch has two small controls: a
  copy of everything held (it downloads as `assisa-request-<id>.json`: the form's details, the
  conversation, the checks, Assisa's case, the audit trail and the history, with how long it is
  kept), and delete, which asks first and says what goes. Deleting removes the request from storage
  for good (and from every list); what is left is its history, with one more line: who deleted it
  and when, never what was in it. That history goes too, one retention period later. A copy taken
  is a line in the history as well. Only a manager, only for their own branch's requests (a manager
  may read another branch's, but not take a copy away or delete it), never the kiosk; a request
  with a refund waiting for a decision is decided first. Code: `server/requests.ts`,
  `ui/molecules/CustomerData.tsx`. Tests: `tests/server/dataRights.test.ts`,
  `tests/request/customerData.test.ts`.
- **The history names, never values.** Each line says when, which staff member's console saved it,
  what happened (started, changed, discarded) and the NAMES of what changed (`values.amount`,
  `chat`…), with the status before and after. Never what a detail was changed to.
- **Who may use it.** The staff console only: demo guests are refused (403), even for reading. With
  staff accounts (above), the signed-in staff member, by their account: staff see and change their own
  branch's requests, managers every branch's (`canSeeBranch`, the console's own rule). Without staff
  accounts, the demo sign-in (`X-Assisa-Staff-Id`), behind `STAFF_PASSCODE`; with no passcode set,
  only this machine. `requestsAccess` in `server/voiceProxy.ts` is the one place that decides, so
  the bank's own sign-in can replace it later.
- **Checked on the way in.** Every part of a request is checked against its shape and size (text
  lengths, list lengths, the workflow's own field names); unknown fields are refused, as is a body
  over 512 KB. What was set when a request was started (ID, branch, staff member, request key) can't
  be changed.
- **If the server can't be reached,** nothing is lost from the screen: the console says calmly that
  changes aren't saved yet, keeps everything on screen, and saves by itself as soon as it can (or at
  "Try again now"). Signing out with changes not saved asks first; closing the tab asks the browser's
  "Leave site?". Nothing is ever kept in the browser's own storage. If Upstash fails, the server says
  so (503) rather than quietly keeping requests in memory.
- **Example requests.** A laptop with no storage connected starts with the synthetic examples from
  `data/seed.ts`, each marked "Example": they are never saved or changed on the server.
- Code: `server/requests.ts` (the API and its checks), `server/requestStore.ts` (memory and Upstash),
  `features/request/saved.ts` (the console's side), `ui/organisms/RequestHistory.tsx`,
  `ui/molecules/SaveState.tsx`. Tests: `tests/server/requests.test.ts`, `tests/request/saved.test.ts`.

## Bank Privacy Mode

In a bank, what a customer says and gives must not leave the device and this server for an outside
service. Bank Privacy Mode is that rule, kept by the **server** (`server/bankPrivacy.ts`), so a
changed or out-of-date browser can't go round it. It applies to signed-in sessions: staff, the branch
kiosk, the passcode, the console on this machine. "Try the demo" visitors, whose details are made up,
are never in it.

| Setting | Values | Left out |
|---|---|---|
| `BANK_PRIVACY` | `on`, `off` | **On** wherever staff accounts are set up (`STAFF_ACCOUNTS`: a bank's own deployment). Off otherwise (a laptop, the public demo site). |
| `GUEST_DEMO` | `on`, `off` | **Off** wherever Bank Privacy Mode is on; on otherwise. "Try the demo" (`/try`) and its outside services. |

**Who is a guest.** Being a guest is only something a browser says about itself (a header). So:

- a request with a valid staff session, or the right passcode, is never a guest's, whatever it says;
- where Bank Privacy Mode is on, the demo is switched off unless `GUEST_DEMO=on`: a request that calls
  itself a guest is refused at every outside service (speaking, listening, understanding, reading a
  visitor's form), and `/try` opens the sign-in instead. Turn it on only for an address no customer
  uses: with it on, a changed browser on the bank's tablet could call itself a guest.

**Listening stays on the device.** `/api/stt` refuses a signed-in session's recording without
reading it, so nothing can be passed on to a speech service. The browser listens with Whisper, on the
tablet (`features/voice/stt/whisper.worker.ts`), and never with OpenAI or the browser's own speech
service (in Chrome that one sends the recording to Google). Until the server has said whether the
mode is on, a signed-in browser sends nothing on a guess.

- **The model reaches every deployment by itself.** The tablet looks for it on this app's own server
  first (`/models/`), and otherwise downloads it once from Hugging Face (`Xenova/whisper-base.en`)
  and keeps it in the browser's cache (`features/voice/stt/listeningModel.ts`). That download is the
  model's published files only: no audio and no words go with it. Every file is pinned by size and
  SHA-256 (`features/voice/stt/listening-model.json`); a file that doesn't match, from wherever it
  came, is never used. The WebAssembly it runs on is always in the build (`server/listeningRuntime.ts`
  copies it into `dist/models/ort/`), so nothing is fetched from a public code CDN. In a Vercel build
  the listening thread may reach only this app and Hugging Face (`scripts/listening-policy.mjs`, sent
  as that thread's Content-Security-Policy). Putting the model on our own server is optional:
  `npm run listen:model` in `apps/staff-app` (it fetches the same pinned files into `public/models`,
  which git ignores, checks each one, and copies the WebAssembly; `-- --list` only lists them;
  `-- --gpu` adds the larger form for tablets with a usable graphics card, which is used only from our
  own server). The pages must be served with the two cross-origin isolation headers in
  `vite.config.ts` (already set for Vercel).
- **If it can't be had, nothing breaks, and nothing goes to the cloud.** Every file is checked before
  the model starts. If one can't be had (offline on the first visit) or doesn't match its pin, still loading, can't run on the tablet, or takes too long twice running (20 seconds plus
  four times the answer's length), nothing listens: Assisa says once, aloud, "I can't hear you just
  now. Please type your answer below", the turn line says the microphone is off, and the customer
  types or taps. When the model becomes ready she listens again by herself; a tap on the microphone
  tries again. Voice settings shows the state to staff.
- **English only, and less sure of Nigerian names.** The model that fits on a tablet is small
  (`whisper-base.en`). It hears Nigerian English less well than the cloud service did, and it does
  not follow Nigerian Pidgin (`features/voice/stt/onDevice.ts`). So in Pidgin, in this mode, the
  kiosk starts the conversation by typing and tapping, and no microphone is offered. Assisa still
  speaks Pidgin and understands typed Pidgin.

**Understanding stays on the device.** The understanding model is off in this mode: `/api/understand`
refuses a signed-in session without reading what was sent, so no sentence reaches a model, redacted
or not, and the browser doesn't ask (`wantsAI`). Assisa's own rules (`features/assistant/`) read
every answer: amounts, dates, channels, names, corrections, "I don't have one", and several of them
from one sentence ("My name is …, I transferred two million naira yesterday through the app …").
A name is kept whole and exactly as said; one she can't be sure of is shown and she asks for it
spelled or typed. Staff see each detail as Captured, Needs confirmation, Confirmed, Corrected or
Missing (never a percentage).

**When her rules can't answer, a reply in her words, from a de-identified sentence.** For a question,
a worry, "what happens next?", small talk, or a box on an uploaded form the customer doesn't
understand, the browser asks `/api/converse` (`features/assistant/converse.ts`, `server/converse.ts`):

- only the customer's sentence with every personal value replaced by a placeholder ([NAME], [PHONE],
  [EMAIL], [ADDRESS], [ACCOUNT], [REFERENCE], [AMOUNT], [DATE], [NUMBER], [DETAIL]), done in the
  browser and again on the server (`features/privacy/deidentify.ts`); the form's field labels and
  questions with each one's state (captured, missing, needs confirmation), never a value; and the
  question she is asking. Any form: the bank's, or a school's, hospital's or utility's that was
  uploaded;
- the model only phrases. Its reply can't set or change a detail: her rules stay the only source of
  truth, and her own question follows the reply;
- the server checks every reply before it goes back: no personal value, no placeholder, no number
  but a small one, no link or email, no promise of an outcome, no "I've noted". One that fails is
  dropped and she says her fixed line. One that passes is signed; `/api/tts` voices it, in her one
  voice, only with a valid signature and after checking it again. It is never cached or stored, and
  only timings are logged;
- her fixed (recorded) lines still answer the common moments, at once and for free.

`PRIVATE_REPLIES=off` turns this path off (her fixed lines only). Left out: on.

**The outside voice says approved fixed lines only.** For a signed-in session, `/api/tts` (by `POST`
or by address, OpenAI or Gemini) says a line only when the whole of it, from the first word to the
last, is Assisa's own fixed wording (`features/privacy/approvedLines.ts`): the lines in the language
files that take no detail of the customer's, the same lines with their open place left empty
("Thank you." for "Thank you, Emmanuel."), and the questions, hints and choices of the complaint form
and of the bank's published forms. No fixed line contains a customer's name, amount, date, number,
address or answer, so no such line can pass; nothing has to be recognised or redacted. Nothing may
ride along either: a request with names to pronounce, or with a delivery note that isn't one of
Assisa's own (`STYLES` in `features/voice/instructions.ts`), is refused. A refused line is not passed on to
anyone, in whole or in part.

**Focused listening on the device.** The on-device path uses the same recorder as every other
(`features/voice/stt/micRecorder.ts`): the browser's echo cancellation and noise suppression, her
voice-activity and turn detection, and the customer-focus voiceprint (`features/voice/focus/`). A
small headset at the kiosk is used like any microphone (the browser picks it when it is plugged in).
Words that direct people in the branch ("Please go to counter three") are never taken as an answer to
a number or a day, whoever said them (`features/assistant/elsewhere.ts`): she asks again. With one
voice (Web Audio), the customer can always cut in: she pauses at once and stops when it is them.

**One voice, and the details on the screen.** The customer hears one voice from start to finish:
hers (OpenAI by default; Gemini only where `GEMINI_STAFF_VOICE=on` allows it). The tablet's own voice is
never used in this mode. Each message is shown in full on the screen, and what she SAYS of it is
worked out first (`features/voice/tts/oneVoice.ts`):

- a sentence wholly of her fixed wording is said as it is (a recording shipped with the app in
  `public/voice`, else the copy kept on the tablet, else her voice service);
- a sentence with the customer's name, phone, email, address, account number, reference, amount or
  date in it is never sent to be spoken: she says a safe fixed line in its place, in the same voice,
  and the detail stays on the screen ("I've noted your phone number. It's on the screen.", "Is the
  account number on the screen right?", "Thank you." for "Thank you, Ada."). The safe lines are
  varied (`natural.onScreen…` in the language files), and never two running;
- the first time in a visit she adds that the staff can read the details out, for a customer who
  can't read them ("Your details are on the screen. If you'd like them read out, please ask a member
  of staff.");
- if her voice can't speak just now, the message is shown as text only: no other voice stands in.

Amounts and dates are not said aloud in this mode either (a choice the owner made; it can be
revisited: they are less sensitive than a phone or account number).

`/api/voice/status` says which way a deployment is set: `"privacy": { "bank": true }` and
`"demo": { "open": false }`. Tests: `tests/server/bankPrivacy.test.ts` (requests posted straight at
the routes, with a customer's details in them), `tests/privacy/approvedLines.test.ts`,
`tests/privacy/bankMode.test.ts`, `tests/voice/onDevice.test.ts`, `tests/voice/oneVoice.test.ts`, `tests/voice/listeningModel.test.ts`, `tests/server/privacyRawDetails.test.ts` (every kind of private detail posted at every route). The owner's six banking scenarios run with the mode on in `tests/assistant/scenarios.test.ts`, and the seven of the one-voice brief in `tests/assistant/finalScenarios.test.ts` (with `oneTurn`, `elsewhere` and `converse` tests beside them; `tests/server/converse.test.ts` for the reply path).

## Privacy and evidence safeguards

- **Redaction first.** BVN/NIN, card numbers, PINs, OTPs and passwords are removed before anything
  reads the message, including when they are said as words ("two two one …"). The AI copy is
  redacted in the browser before it is sent.
- **And again on the server, which is what counts.** A browser can be changed, or be an old copy,
  so the server never passes on what it was sent as it came. `server/privateDetails.ts` rebuilds
  every text bound for the understanding model with the browser's own removal rules (the same
  functions, through `features/privacy/removal.js`): the message, Assisa's last lines, the details
  she has and the story so far. A BVN, NIN, card number, PIN, OTP, card security code or password is
  taken out; a long number becomes "[number]"; phone, account, email, address and reference are
  sent only as "(given)", on any form; anything else a browser adds is left out. A careful browser's
  message goes on unchanged. Tests: `tests/server/understandPrivacy.test.ts` (raw details posted
  straight to the route, and what then leaves for the model), `tests/privacy/serverRemoval.test.ts`.
- **The AI sees as little as possible.** Long numbers in the message become "[number]" (Assisa's
  rules read them on the laptop). Phone, account, email, address and reference are sent only as
  "(given)"; the name and the complaint details are sent so it can follow the conversation.
- **Evidence, not trust.** An AI value is used only if the customer's words support it: numbers
  and names must be in what was said, a day must be in their own words, and a choice only the AI
  reads that way is checked with the customer ("Just to be sure…"). A detail already given changes
  only when the customer means to correct it.
- **Three forms of a private detail** (`present` in `features/assistant/answers.ts`, policy in
  `data/workflow.ts`): the exact value, which is what is submitted (`features/request/payload.ts`);
  the screen form in the customer's read-back (`••••••4884`, `••••5004`, `emmanueltosin••••@gmail.com`,
  `•••, Abeokuta, Ogun State`); and the spoken form ("ending in 4884"; the address is not said aloud,
  and the read-back never says the email). The staff form shows full values for staff to check.
- **A spoken email is spelled back once, before it counts** (`spellBack` in
  `features/assistant/agent.ts`): "Let me spell it back, so you can check: A, D, E, 2, 2, 1, at gmail
  dot com. Is that right?", so a customer who can't read the screen can check it by ear. This happens
  however the email came (an answer, a correction, after the read-back); "yes" carries on where Assisa
  was. After two misses it also goes in the typing box. A typed email isn't spelled. A spelled line is
  never kept as a saved voice clip (`features/voice/keepable.ts`).
- **No listening during the identity check** (`micAllowed`); the customer can still type.
- **Corrections at any point** (`correctionIn` in `features/assistant/corrections.ts`). A message is
  checked for corrections before it is taken as an answer. Each detail named gets its own part of the
  message: "my phone number is wrong. It should end in 5044, and the email should be …" corrects both
  ("Got it. I've corrected your phone number and email address."). "Not five four, it is four four"
  puts digits right. "123 Main Street. Also, my phone number is wrong." keeps the address and asks
  for the phone number. "Something is wrong" asks which detail; Assisa never guesses one, and talk
  about a mistake is never stored as an answer.
- **No confident guessing.** The complaint type needs a plain statement or the option itself; an
  unclear outcome ("the transfer went through, but my balance didn't change") stores nothing and
  Assisa asks. A day that could be more than one date, or an email with numbers said as words
  ("thirty seventeen"), is checked first. A year the customer says is kept. The customer's own words
  are kept beside every answer (`heard`). The type of transaction (transfer, card payment…) is
  separate from the channel (mobile app, internet banking, USSD, ATM, POS, branch), and the channel
  is only what was said.
- **Names and identity.** Names are kept as given: every part and accent ("Ogunde Ìkẹyìn"), a typed
  spelling's capitals, spelled-out names ("O-G-U-N-D-E-Y-I"); the AI can't shorten one. A spoken name
  is said back to check ("If not, please spell it…"). The identity check (the staff member's
  "Verified" stands in for the bank's system) confirms the person, not a transcribed spelling: only
  a name the bank's record returns is stored as verified (`identity.bankName`), apart from what the
  customer said. If the customer disputes that name, Assisa says so once ("I have a different name
  on the bank's record… I'll ask the staff member to review it"), once briefly, then not again; the
  identity is "needs review", and confirming and sending wait for the staff member's "Name reviewed"
  (`applyIdentity`, `resolveIdentity`). Details the bank's integration returns are confirmed, not
  asked for again; the demo returns none.
- **Honest acknowledgements.** "I've noted …" only after a value is accepted. "Not sure" gets help
  first (the options), and only then "I'll mark it as not known"; an unclear answer gets a
  clarifying question; the AI's suggested reply may never claim something was noted.
- **Every required detail before the review.** The review starts only when every required detail
  in the workflow (including the type of transaction) is there and nothing is unsure; "yes" at the
  review with something missing asks for it; the staff's read-back button follows the same gate.
- **A calm review.** One full read-back. A correction then gets one short line ("I've corrected the
  email address. The review on your screen has been updated. Is there anything else you'd like to
  change?"), the card updates in place, and "no, that's all" leads to the final confirmation, which
  names any corrected critical detail. "That's all" alone never confirms. "What about the type of
  transaction?" is answered, not stored.
- **The review card** follows the reviewed order in two columns (Customer name | What happened,
  Amount | Transaction date, Type of transaction | Where it happened, Reference | What the customer
  wants, Phone | Email, Home address | Account number), switches to one column when the card is
  narrow, and wraps long values inside the card (`REVIEW_ORDER`, `readbackCard`).
- **Corrected critical details.** An ordinary detail is acknowledged ("Of course. I've corrected …") and the
  conversation carries on. A critical detail (what happened, amount, date, account number) that is
  corrected, by the customer or by staff, is marked: the read-back card shows it as "corrected" and
  asks the customer to make sure it's right, and nothing can be sent until they confirm the read-back
  (`withCorrection` in `features/request/fields.ts`).
- **One steady style.** Answers are noted as "Thank you." or "Okay." then "I've noted …"; corrections
  as "Of course. I've corrected …"; a missing optional detail as "That's alright. We can
  continue without it."
- **Nothing personal is cached.** Voice lines saved on the laptop never contain any part of the
  customer's name or details (`features/voice/keepable.ts`).
- **What is sent to be spoken.** The lines Assisa says go to the voice service as text. They carry
  an account or phone number only as its last four digits and never the home address
  (`tests/voice/spokenDetails.test.ts` runs a whole conversation and checks every line). They do
  carry the customer's name, the amount and day, a transaction reference, and an email the customer
  said aloud, spelled back once (above).
- **Still to decide with the bank:** listening sends the raw audio to OpenAI before any redaction,
  so a number said aloud reaches the speech service: sound can't be redacted. A pilot needs a
  bank-approved speech service, or on-device listening (private listening, Whisper), before real
  customers. The understanding model is also sent the customer's name, an email or address in the
  message it is reading, and the customer's own account of what happened.

Tests: `npm test --workspace=@assisa/staff-app` runs the conversation scenarios, including the
full conversation from the live test end to end (`tests/assistant/endtoend.test.ts`). All tests live
in `tests/` (Vitest), apart from the code they check: `assistant/`, `guest/`, `request/`, `voice/` and `server/`.
They call no services and spend nothing.

## Talking naturally

Assisa varies the small words of a conversation so she doesn't sound like a list of prepared
responses (`src/features/assistant/natural.ts`). For each situation there are a few equivalent fixed
lines in the language files (`natural` in `lines/en.ts` and `lines/pcm.ts`): noting an answer,
correcting one, carrying on without a detail ("That's alright. We can continue without it."),
understanding a customer's account, answering someone upset, asking again, and moving on.

- She never opens a message with the same word as her last one, and never says one line twice in a
  reply.
- A filler ("Mm-hmm.", "Hmm…", "I see.", "Right.", "Okay.", "Well…", and "Ehen." in Pidgin) opens
  about one turn in four, only where it fits: noting a plain choice, carrying on without a detail,
  asking again, moving on, acknowledging an account. Never on a read-back, a confirmation, a check, a
  corrected value, an amount, a date or a number, and never when the customer is upset.
- When a customer sounds upset ("my money has disappeared"), she says she's sorry, calmly, and that
  they'll go through it together. She never promises an outcome.
- From a customer's account she repeats what she is sure of (what happened, the amount, the day, the
  channel) and asks only for what is missing.
- Every line is fixed, so it can be recorded, checked by a native speaker, and said by her own voice in
  Bank Privacy Mode (each is on the approved list automatically). Nothing here changes a value, the
  validation, or what counts as a confirmation (still only a plain yes).
- The choice is random in use. Tests make it deterministic (`tests/setup.ts`, `setNaturalRandom`).

## Recordings that ship with the app

The owner's voice kit (the phrase list, recording, the A/B comparison and the scorecard) is described
in `docs/VOICE_EVALUATION.md`.

Some lines never change: the demo's welcome is the same ten short lines for everyone (a hello for the
morning, afternoon and evening, what she is for, and that this is a demo; in English and Pidgin).
They are recorded once, in Assisa's usual voice, saved in `public/voice`, and played from those
files. The voice service is never asked for them.

- **What it saves:** a recorded line costs nothing, on any device, however often it is heard. Before,
  each line was kept on the device and by the hosting's network after its first play, which usually
  worked but was never certain, and never on a fresh browser or a laptop.
- **It still speaks without credit.** A recorded line plays even when the voice service is out of
  credit, resting or not set up, so the first thing a visitor hears doesn't depend on it.
- **How the app finds one:** a line's audio is named by its words, voice and delivery
  (`src/features/voice/tts/clipId.ts`). `public/voice/index.json` lists the recorded ones; the app
  reads it once and, for a listed line, fetches `/voice/<id>.pcm` (or the smaller `.adpcm` on the
  slowest connections) instead of calling `/api/tts` (`src/features/voice/tts/shipped.ts`).
- **What is not covered:** a line said in a voice the visitor chose themselves, and every line that
  isn't recorded, are asked of the voice service as before.
- **Making the recordings:** `npm run voice:record` (with the app running with its key; add its
  address if it isn't `http://localhost:5174`). **This spends voice credit, once**: ten short lines
  the first time. Lines already recorded are skipped, so running it again costs nothing.
  `npm run voice:record -- --list` only lists the lines. `-- --phrases` also records her frequent
  conversational lines (about 60), `-- --all` every fixed line in `docs/voice/phrases.csv`,
  `-- --pieces` her 278 pieces for "Read it to me" (below). Then commit `public/voice`.
- **When the voice changes** (`VOICE_VERSION` in `clipId.ts`), recordings made for the older voice are
  ignored until the command is run again, so an old voice is never played beside a new one.
- **Now (26 Nov 2026):** the voice's direction changed (`assisa-voice-v6`: listening sounds,
  contractions, feeling by moment, in `src/features/voice/instructions.ts`). The ten recordings in
  `public/voice` are from v5, so they are ignored and the welcome is asked of the voice service until
  the command is run again.
- Until the recordings are made, the list is empty and the welcome is said by the voice service, as
  it was. Tests and checks never run the command.

## What one demo conversation costs

The demo dashboard (`/api/demo/stats`) has a **Cost per conversation** section: what one guest demo
costs in OpenAI services, so the daily guest cap and pricing can be set from real numbers.

- **How it is measured:** after each paid call a guest makes, the server reads the usage OpenAI
  sends back and prices it with the table in `server/prices.ts`:
  - listening (`gpt-transcribe`): the seconds of audio heard, at $0.0045 a minute;
  - understanding (`gpt-5.4-mini`): the tokens in (cached ones cheaper) and out;
  - speaking (`gpt-realtime-2.1-mini`): the text and audio tokens in its `response.done` report.
    The old speech model (the fallback until 6 January 2027) reports no usage, so it is estimated
    from the length of the audio. Gemini voices use their free allowance and aren't priced.
- **Per conversation:** each call is added to its demo's total, by the same random id the step
  counts use (the browser sends it as `X-Assisa-Demo`). Only numbers are kept: dollars and call
  counts per service, when the demo began and whether it reached Done. Never what was said, the
  audio, an address or a name. Kept in Upstash when connected (else memory): all-time totals, and the
  last 200 conversations for the average, median and highest (`server/costs.ts`).
- **What the dashboard shows:** average, median and highest per full demo (one that reached Done;
  until there is one, every conversation), the split between listening, understanding and speaking,
  the latest conversations as columns, how many were measured, and the most today's guest cap could
  cost a day (`GUEST_DAILY_LIMIT` calls, each priced like the costliest kind of call). A call with no
  usage report (cut short) or no price is counted apart, never as free.
- **Practice mode** (`VOICE_MOCK=1`) spends nothing: the stand-in services report made-up usage of a
  plausible size, kept apart from the real numbers, and the section says **Practice data**.
- **Prices:** checked on 7 November 2026 on [OpenAI's price list](https://developers.openai.com/api/docs/pricing).
  To update, change `server/prices.ts` (the rates and the `PRICES_CHECKED` date) and redeploy.

**Taking the real measurement** (spends a little OpenAI credit, so only when you choose):

1. Deploy, with Upstash connected, so the numbers survive restarts and all copies of the server
   share them.
2. On the live site, run three full demos with **Try the demo**: talk to the end and confirm the
   form (Done), speaking rather than typing, as a guest would. Use a different situation each time.
3. Open `/api/demo/stats` (type the STATS_KEY in the box) and read **Cost per conversation**: the average per full
   demo is the number to plan with; the highest shows how far one demo can go.
4. To size the cap, compare the most a day with what you are willing to spend, and change
   `GUEST_DAILY_LIMIT` in Vercel's settings if needed.

## Rules it demonstrates

- **Honest status:**
  - Submitted only after the bank system acknowledges the request, or after staff record the bank's reference for a printed form.
  - No reply means it stays **Pending**.
  - Unreachable means **Failed**: not sent, and safe to retry with the same request key, so it is never duplicated.
- **Sandbox references** start with `SBX-`, so they can't be mistaken for real bank references.
- **Where each value came from** is shown on every field: customer said, Assisa understood (with a confidence score), or staff entered. The screens say "Assisa", never "AI".
- **Nothing is invented.** Missing values are asked for. A low-confidence critical value must be checked with the customer before the request can move on.
- **Nothing is stored in the browser.**
  - Requests are saved on the server (see "Saved requests" above); in the browser they are in memory only: no localStorage and nothing in the URL.
  - Signing out, or 10 minutes without activity, clears the screen (after saving the last changes). A warning appears 1 minute before.
- **Voice is for the demo and testing.** With real customers, it stays off until the bank approves a speech service for customer data (see "Before real use").
- **The printed form:**
  - fits one A4 page;
  - the signature line stays blank;
  - the footer reads "Prepared with Assisa · confirmed by customer".

## Code map

Feature code lives in `features/`; what the screen shows lives in `ui/`, in atomic-design layers.

| Path | What it is |
|---|---|
| `app/App.tsx`, `app/store/` | Screen switching; state, saving to the server, audit trail, branch scoping, inactivity timeout. |
| `data/workflow.ts` | The one workflow: fields, follow-up questions, which are critical. Also the demo staff and sample phrases. |
| `features/assistant/answers.ts`, `corrections.ts`, `evidence.ts` | The engine's parts: reading one answer (and how a detail is said aloud); corrections and details stated outright; checking the AI's reading and reply against what was said. |
| `features/assistant/agent.ts` | The assistant: greeting, questions, checks, read-back, corrections, other services. Returns a `Turn`, so a real AI service can replace it without touching the screens. |
| `features/assistant/interpret.ts`, `server/understand.ts` | Full understanding: asks an OpenAI model what a message means (practice mode and failures fall back to the rules). |
| `features/assistant/understand.ts` | Reads amounts, dates, phone and account numbers, emails and addresses from words. `redact()` runs first. |
| `features/voice/` | `useVoice.ts` (one hook for speaking and listening), `settings.ts`, `instructions.ts` (every speaking instruction, for both voices), `speakable.ts`, `tts/cloudTts.ts` (OpenAI and Gemini voices, streaming, caching), `tts/player.ts`, `stt/` (OpenAI listening, browser listening, microphone recorder, Whisper worker). |
| `features/staff/`, `server/staffAuth.ts`, `staffAccounts.ts`, `staffSession.ts` | Staff sign-in: roles and branch scoping, accounts and password hashes, the signed session cookie, and the sign-in endpoints. `scripts/staff-add.mjs` adds accounts. |
| `server/voiceProxy.ts` | The voice endpoints: hold the API keys, stream speech from OpenAI or Gemini, transcribe answers with OpenAI, and practice mode for tests. |
| `features/language/nigerian.ts` | Yorùbá, Igbo and Hausa sound rules: respells Nigerian names for the voice. |
| `features/request/` | `requestOps.ts` (applying a turn, confirmation rules), `fields.ts` (display, needs-check, blockers), `saved.ts` (loading and saving requests, their history in words). |
| `server/requests.ts`, `server/requestStore.ts` | The saved-requests API (checks, branch scoping, history) and where requests are kept (Upstash or memory). |
| `features/bank/mockBank.ts` | Mock bank system with idempotency keys. |
| `ui/atoms/` | `StatusBadge`, `FieldInput`. |
| `ui/molecules/` | `EditField`, `FieldList`, `SaveState` (the save line and the "not saved yet" banner). |
| `ui/organisms/` | `Shell` (page frame), `ChatPanel`, `VoiceSettings`, `StaffPanel`, `ComplaintForm` (live and print), `SendPanel`, `PrintSheet`, `RequestTable`, `RequestHistory`. |
| `ui/screens/` | Login, Dashboard, Requests, Request (the assisted request), RequestDetail. |
| `styles/` | On the design-system tokens. `index.css` imports the rest in order: `base/`, `console/`, `request/`, `guest/`. Run `npm run format:css` from the repo root after editing. |
| `../tests/` | All tests, by area: `assistant/` (conversation scenarios, corrections, privacy, read-back), `guest/`, `request/` (saving), `voice/`, `server/` (guest caps, voice profile, refused voices, saved requests). |

## Before real use

The PRD's conditions still apply:
- the bank's own sign-in (the email and password accounts are for an early pilot) and approved notice wording;
- an approved speech service before voice is switched on;
- a real backend over a documented REST contract, never a direct database connection (the saved-requests API above is that contract's first part; the bank chooses where it runs and how long requests are kept);
- the bank's chosen way of receiving requests;
- a security and privacy review.
