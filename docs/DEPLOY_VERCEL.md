# Deploying to Vercel (test deployments)

There are three Vercel projects from this one repository, each with its own free `…vercel.app` address:

| Project | Folder | What it is |
|---|---|---|
| **assisa-site** | `apps/landing` | The public website. Static files only. |
| **assisa-staff** | `apps/staff-app` | The staff console, the guest demo (`/try`) and the server parts (voice, listening, AI understanding, demo limits) as one Vercel Function. |
| **assisa-form-first** | `apps/form-first` | Static form-first interface (16 individual questions). Its `/api/*` requests are rewritten to `assisa-staff`, which supplies the protected OpenAI voice, listening, and understanding services; it stores no API keys itself. |

**The two are also served from one address.** `apps/staff-app/vite-plugin-form-first.ts` mounts the
form-first app at `/form-first` — its dev server in development, and its `dist` (copied by
`scripts/vercel-output.mjs` into `.vercel/output/static/form-first`) in a build. So the kiosk hands a
form over to `/form-first/try?form=bank`, a path on the origin the visitor is already on. That is what
makes it testable from a preview of this repository, which is one address per port, and it means a
preview never points a visitor's browser at `localhost`.

When opened on its own `assisa-form-first` address, Vercel rewrites `/api/*` to the `assisa-staff`
project so the form still uses the shared engines. The staff deployment must have `OPENAI_API_KEY`
configured and `GUEST_DEMO=on` for public visitors; its existing guest limits still apply. In local
development, run the staff app on port 5173 beside form-first on port 5176.

Every push to `main` redeploys all three. Every pull request gets its own preview address.

## How the staff app is built for Vercel

`apps/staff-app/vercel.json` runs `npm run build:vercel`, which:

1. type-checks and builds the app (`dist/`);
2. runs `scripts/vercel-output.mjs`, which lays out `.vercel/output/` in Vercel's Build Output format:
   - the app as static files;
   - `server/vercel.ts` and the server code it uses, bundled into one Node function;
   - the routes: `/api/…` goes to the function, and every other path goes to the app.

The function uses the same request handler as the local dev server (`server/voiceProxy.ts`), so the API behaves the same on a laptop and on Vercel.

## First setup

In Vercel, go to **Add New → Project** and import `Progressive-001/Assisa-2026`. Don't use "Services". Use **Import single project** twice.

### 1. The public site (`landing`)

- Click **Import single project** next to `landing`. The root directory becomes `apps/landing` and the framework is detected as Vite.
- Project name: `assisa-site`.
- Click **Deploy**. Note its address, for example `https://assisa-site.vercel.app`.

### 2. The staff app (`staff-app`)

- Go back, and click **Import single project** next to `staff-app`. The root directory becomes `apps/staff-app`, and `vercel.json` takes care of the build.
- Project name: `assisa-staff`.
- Under **Environment Variables**, add:

| Name | Value | Notes |
|---|---|---|
| `OPENAI_API_KEY` | your OpenAI key | Best as a separate key in its own OpenAI project, with a low monthly budget (for example $10), so a mistake can't run up the bill. |
| `STAFF_PASSCODE` | a passcode you choose | **Required on a public address without staff accounts.** The staff console asks for it before it can use voice or AI. The demo doesn't need it. Ignored once `STAFF_ACCOUNTS` is set. |
| `STAFF_ACCOUNTS` | the line `npm run staff:add` prints | Optional: turns on staff sign-in (work email and password) for a pilot. Then the next two are needed too. See the staff app's README, "Staff sign-in". |
| `ALLOWED_STAFF_DOMAINS` | the bank's email domains, e.g. `examplebank.com` | Only these may sign in. |
| `STAFF_SESSION_SECRET` | 32+ random characters (`openssl rand -base64 48`) | Signs the session cookie. Keep it private; changing it signs everyone out (see the README for rotating it). |
| `STATS_KEY` | any long random text | Opens the demo dashboard (who used it, and their feedback) at `/api/demo/stats`. Open the page and type the key in the box, or send it in the `X-Stats-Key` header. Keep it out of the address: `?key=…` still works for one more release, with a warning, and then stops. Keep it private: anyone with it can read the feedback. |
| `VITE_SITE_URL` | the site's address from step 1, ending in `/` | For the demo's "Exit" and "Back to the site" links. |
| `GEMINI_API_KEY` | optional | Only if you use the Gemini voice. It is given to "Try the demo" visitors only: signed-in staff and the branch kiosk never get it. |
| `GEMINI_STAFF_VOICE` | leave out, or `on` | Optional. `on` lets signed-in staff and the branch kiosk use the Gemini voice too. Only once the bank has agreed to Google's data terms. |
| `BANK_PRIVACY` | leave out, `on` or `off` | Bank Privacy Mode: a signed-in session's listening, understanding and customer details never leave for an outside service (the staff app's README, "Bank Privacy Mode"). Left out: **on** once `STAFF_ACCOUNTS` is set, off without it. Set `off` only for a deployment with no real customers. |
| `PRIVATE_REPLIES` | leave out or `off` | In Bank Privacy Mode, when her fixed lines don't cover what a customer said, a reply in her words is written from a de-identified sentence (no names, numbers, amounts or dates; field names and states only) and checked before it is voiced (the staff app's README). Left out: **on**. `off`: her fixed lines only. |
| `GUEST_DEMO` | leave out, `on` or `off` | "Try the demo" (`/try`). Left out: **off** wherever Bank Privacy Mode is on (so setting `STAFF_ACCOUNTS` on a deployment switches its public demo off), on otherwise. `on` opens it again; only for an address no customer uses. |
| `REQUEST_RETENTION_DAYS` | a number of days, e.g. `90` | Optional. How long a saved request is kept after the last thing recorded in its history; then it and its history are deleted. 90 if left out. For the bank to set. |
| `RESEND_API_KEY` | your Resend key | Emails the contact forms (the site's pilot request and the demo's "Get started") and the demo's feedback. |
| `CONTACT_TO` | the email address that receives them | Until a domain is verified in Resend, this must be the address the Resend account was created with. |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | from the Upstash database's **REST API** section | Keeps the demo's limits, usage counts and feedback through restarts. Connecting Upstash from Vercel's **Storage** tab adds `KV_REST_API_URL` and `KV_REST_API_TOKEN` instead; either pair works. |

- Never set `VOICE_MOCK` or `GUEST_LIMITS=off` on Vercel. They are for your own machine only.
- Click **Deploy**. Note its address, for example `https://assisa-staff.vercel.app`.

### 3. Link the site to the staff app

- In **assisa-site → Settings → Environment Variables**, add `VITE_STAFF_APP_URL` = the staff app's address, ending in `/`.
- Go to **Deployments**, and choose **Redeploy** on the latest one. `VITE_…` settings are read when the site is built, so a redeploy is needed.

"Sign in" on the site then opens the staff console, and "Try the demo" opens `…/try`.

## Checking a deployment

- Site: open the address; "Try the demo" should open the demo.
- Demo: pick a situation, choose **Type**, and tap the name when Assisa asks.
- Staff console: open the staff app's address. Without staff accounts it asks for the passcode, then shows the demo staff list; with them, it asks for a work email and password, and the header shows who is signed in.
- Demo dashboard: open `https://<staff address>/api/demo/stats` in the browser and type the `STATS_KEY` in the box. It shows how many people used the demo, how far their demos got, charts by day, what the feedback says, and everything people wrote (newest first, with filters), plus **Download feedback (CSV)** for Excel or Google Sheets. Feedback is kept for 12 months, then removed; nothing anyone said in the demo is kept. Each feedback is also emailed to `CONTACT_TO`. On your own machine, `http://localhost:<port>/api/demo/stats` shows that machine's tries, and `?live=1` the live site's.
- Settings: `https://<staff address>/api/voice/status` shows `"limits": "shared"` once Upstash is connected, and `"contact": { "configured": true }` once the email settings are in.
- Contact form: send one from the site's Contact page; the email arrives at `CONTACT_TO`.

## Security headers on the staff app

`apps/staff-app/scripts/security-headers.mjs` holds them, `scripts/vercel-routes.mjs` lays them into the routes (`scripts/vercel-output.mjs` writes them out), and `tests/server/securityHeaders.test.ts` checks them. On every response:

| Header | Value |
|---|---|
| `Strict-Transport-Security` | `max-age=31536000; includeSubDomains` |
| `X-Content-Type-Options` | `nosniff` |
| `Referrer-Policy` | `strict-origin-when-cross-origin` |
| `Permissions-Policy` | the microphone for this app only (`microphone=(self)`); camera, location, payment, USB, Bluetooth, sensors and screen capture off |
| `X-Frame-Options` | `DENY`. Nothing embeds the staff app: the website only links to it ("Sign in", "Try the demo") and posts its contact form to `/api/contact`. |
| `Cross-Origin-Opener-Policy`, `Cross-Origin-Embedder-Policy` | `same-origin`, `credentialless`: as before, so private listening can use every core |

On every page (not on `/api`), as **`Content-Security-Policy-Report-Only`**. The browser reports what it would block and blocks nothing:

| Rule | Allows | Why |
|---|---|---|
| `default-src` | `'self'` | The base: this app only. |
| `script-src` | `'self'`, `'wasm-unsafe-eval'`, `https://cdn.jsdelivr.net`, two hashes | WebAssembly for on-device listening (Whisper) and the form reader. jsDelivr is where Tesseract (the form reader, only when a form is uploaded) takes its worker script and core. The two hashes are the inline scripts in `index.html` (theme before first paint, "browser too old"), worked out from the built page. No `'unsafe-inline'`. |
| `worker-src` | `'self'`, `blob:` | The listening and pdf.js workers are this app's own files. Tesseract starts its worker from a blob. |
| `connect-src` | `'self'`, `https://huggingface.co`, `https://*.huggingface.co`, `https://*.hf.co`, `https://cdn.jsdelivr.net` | Our own `/api`. The on-device model from Hugging Face (`/try`, when the app's own `/models/` has none), which hands large files to its download hosts under `hf.co`. Tesseract's WebAssembly and English language file. |
| `img-src`, `media-src` | `'self'`, `data:`, `blob:` | Form pages and recordings made in the browser. |
| `style-src` | `'self'`, `'unsafe-inline'` | Inline style attributes and the loader's style block. |
| `font-src` | `'self'`, `data:` | The app has no outside fonts. |
| `frame-ancestors` | `'none'` | Nobody may frame the app. |
| `object-src`, `base-uri`, `form-action` | `'none'`, `'self'`, `'self'` | No plug-ins, no changed base address, forms post only to this app. |
| `report-uri` | `/api/csp-report` | See below. |

The on-device listening thread keeps its own, stricter, enforced policy (`scripts/listening-policy.mjs`). It is a different header, `Content-Security-Policy`, on that one file.

`/api` answers: JSON replies carry `Cache-Control: no-store` (unless the route has set its own, like the public example form pages) and `X-Content-Type-Options: nosniff`.

### Reports, and switching to enforced

Reports go to `/api/csp-report` (`server/cspReport.ts`). It counts reports by rule and outside host, one count per day, in the shared counters (Upstash when connected, memory otherwise), and the counts go after 30 days. It never reads or keeps the page's address, its text or the code sample a browser may attach. One visitor may send 60 reports an hour, and a day keeps at most 100 different rule and host pairs (a line in the function log says when it is reached). The owner reads the counts at `/api/demo/csp-reports?days=7` (JSON, by day, `days` up to 30), signed in the same way as the stats pages: the `X-Stats-Key` header or the stats sign-in cookie (the address form `?key=` works for one more release, with a warning).

**Switch from Report-Only to enforced after a week with no reports.** Test the kiosk, `/try`, a form upload, and private listening on a real tablet first. Then change the header name to `Content-Security-Policy` in `headerRoutes` (`scripts/security-headers.mjs`) and update the test. Reports for host `inline` or `eval` mean the app has a script the policy doesn't know about: fix that before enforcing.

The separate `assisa-form-first` project (apps/form-first on its own address) is not covered by this: it has its own `vercel.json`.

## The site does not ship private listening

The site's "Watch it fill the form" section mounts the staff app's real kiosk, which brings its voice
code with it. One part of that must not reach the website: the Whisper client starts a worker, and the
worker imports the model runtime (`@huggingface/transformers`, about 22 MB of WebAssembly).

Vercel installs only the dependencies of the project it is building. The site's own list does not
include the model runtime, so building the site failed there:

> Rolldown failed to resolve import "@huggingface/transformers" from
> apps/staff-app/src/features/voice/stt/whisper.worker.ts

It passed on a laptop only because the staff app's dependencies are installed too. Even where it did
build, the site carried 27 MB — the model runtime and the worker — for a demo that refuses every
request and can never run private listening.

So `apps/landing/vite.config.ts` swaps that one file for `apps/landing/src/ui/organisms/kiosk/
whisperClient.stub.ts`, which keeps the same three names and starts nothing. The site's build passes
without the staff app's packages installed, and is about 5.5 MB. The staff app is untouched and still
loads the model, once, on a device that chooses private listening. If the kiosk ever needs a new export from the Whisper client, add it to the stand-in too,
or the site build will fail to type-check.

## Before a bank pilot: Bank Privacy Mode

A deployment with `STAFF_ACCOUNTS` set is in Bank Privacy Mode unless `BANK_PRIVACY=off` (see the
staff app's README, "Bank Privacy Mode"). It works from the first deploy. Three things to know first:

1. **The on-device listening model: nothing to do.** A build from GitHub listens on the device: the
   tablet downloads the pinned model (`Xenova/whisper-base.en`) from Hugging Face once, checks every
   file, and keeps it; the WebAssembly it runs on is in the build. Only the model's files are fetched,
   never anything of a customer's. Optional: `npm run listen:model` in `apps/staff-app` puts the same
   files in `public/models` (git ignores it) and a laptop deploy (`vercel deploy`) serves them from the
   bank's own deployment instead. Check in Voice settings on the tablet: "Private listening" should
   say "Ready" (the first time takes as long as about 77 MB takes to download).
2. **The recordings** in her new direction (`assisa-voice-v6`): `npm run voice:record -- --phrases`
   against `npm run dev`, then commit `public/voice` (docs/VOICE_EVALUATION.md).
3. **A test on the real tablet**: listening by voice in English, her one voice saying a phone number
   is on the screen (never reading it), and what happens with no microphone. Spoken Pidgin isn't followed on the
   device: Pidgin is typed or tapped there.

## Good to know

- **Plan.** Vercel's free (Hobby) plan is for personal, non-commercial projects. It's fine for testing. Move to Pro before using it with prospects or clients.
- **Demo limits.** With Upstash connected, the guest caps and the contact form's limit are counted there, so restarts don't reset them. Without it they live in the function's memory and reset whenever a new instance starts. The demo step counts are still in memory.
- **Saved requests.** The staff console saves its requests, with a history of who changed what and when, in the same Upstash database (no extra settings). Without Upstash they live in the function's memory and are lost whenever a new instance starts, and the console says so under its menu ("Kept until the server restarts"; with Upstash: "Kept on the server"). They need a staff session (with staff accounts) or, without accounts, `STAFF_PASSCODE`: with neither, the deployment refuses them. Demo guests never see or change them. A request and its history are deleted `REQUEST_RETENTION_DAYS` (90 unless set) after the last thing recorded in its history: Upstash drops them by itself when the time comes. Requests saved before this was added get their time the first time someone opens the console's request list after the update, and those last changed longer ago than the period are deleted then.
- **A bank pilot with real customers** will likely run where the bank's rules require, not on this test setup. The code carries over.
- **Logs.** The function logs timings and counts only, never what anyone said. See them under the project's **Logs** tab.
