# The form-first screen: assisa-form-first

**Authority:** the live deployment and its downloadable source listing
(`/assisa-source-code.txt`). Read in full on 2026-11-15, 24 chunks. Where anything in this repo
conflicts with it, **it wins**. This document records what it is, so the work can be checked against
it without fetching it again.

## The finding that shapes the work

The agent deployment is a **standalone single-project Vite app**, not one of the two Vercel projects
this repo already has (`apps/landing` = `assisa-site`, `apps/staff-app` = `assisa-staff`).

| | This repo's `apps/staff-app` | The agent deployment |
| --- | --- | --- |
| Style | hand-written CSS, design-system tokens | Tailwind 4, `src/index.css` |
| Routing | an app with sign-in, console, kiosk, demo | two routes: `/try`, `/staff` |
| Data | requests, audit trail, staff console, cases | a `ChoreographyState` in React state |
| Voice | protected OpenAI TTS, OpenAI listening, and AI understanding through the staff API | browser `speechSynthesis` / `SpeechRecognition` |
| Form | read by a service from an upload | one hand-drawn Meridian form, 37 fields |
| Persistence | server + local drafts | one `localStorage` key |

## Where it is, and how a visitor gets there

The screen is `apps/form-first`, at `/try` (the form) and `/staff` (the staff desk). In the product a
visitor reaches it from the kiosk: `/try` on the staff app opens the kiosk's own welcome, then "What
did you come for?" — the tiles, the bank's published forms, the upload box. Picking the Meridian form
hands over to this screen (`?form=bank`), where the form has the whole screen: her caption above, the
dock below, Assisa's cursor on the paper. That is `apps/staff-app/src/features/guest/formFirst.ts`,
and it is what makes the picking screens the kiosk's and everything after them this app's.

It is reproduced in its own app because it is its own app: Tailwind and the drawn form, not the
staff app's stylesheet and the reading of an upload.

## What was reproduced, and where

The deployment's worth reproducing was **one thing: the A4 form** — the Meridian Trust Personal
Account Opening Form, drawn from the paper and filled in as Assisa asks its questions.

It is reproduced in the staff app, not in an app of its own:

- **The drawing and the reading:** `apps/staff-app/src/data/meridianForm.ts`. The six sections and
  every box at its exact A4 position (`LAYOUT`, `TICKS`, `LABELS`), `drawPage()` producing the two
  pages as SVG (`MERIDIAN_PAGES`), and the reading of the paper (`MERIDIAN_READING`) — which box
  holds which answer, the letter cells, the ticked squares, the boxes left for the counter.
- **The questions:** the same file's tail turns the reading into an ordinary Assisa form with
  `normalise()`, so the paper's boxes become `MERIDIAN_FORM`: 17 fields, the wording of each
  question, the simpler words for each, and the Pidgin (`MERIDIAN_PIDGIN`). Two boxes are never
  asked for — the BVN and the identification number are secrets Assisa does not take — and the
  signature is left to the counter; all three are listed in `MERIDIAN_LEFT_OUT`.
- **The pages served:** `apps/staff-app/server/demoForms.ts` offers the form in `/api/demo/forms`
  beside the example form, and serves its two drawn pages at
  `/api/demo/forms/meridian-personal-ao-01/pages/1` and `/2`.
- **Where a visitor meets it:** `/try` — the kiosk that already existed. Its welcome, its "what did
  you come for?" tiles, its situations, its chat, its read-back card and its staff side are the
  app's own screens, unchanged. The Meridian form is simply one more tile, and when it is chosen the
  two A4 pages fill in beside the conversation, in the app's existing live-form view (`BankForm`,
  `RealForm`) at the boxes the reading gives.
- **The tests:** `apps/staff-app/tests/forms/meridianForm.test.ts` (the drawing, the geometry, no
  secret asked, the options, the inferred date, and one whole conversation filling every box) and
  `apps/staff-app/tests/server/demoForms.test.ts` (the served list and pages).

The deployment's own entrance screens, its nine-step choreography, its cursor and camera, its
`localStorage` submission store and its `/staff` copy were **not** carried over: the owner's
instruction was to use the UI that already exists and take only the form. The `apps/form-first`
prototype that held the first reproduction has been deleted, along with its Vercel project wiring.

## Divergences from the deployment (all, and why)

1. **The entrance is the kiosk's, not the deployment's.** The deployment opens straight on the form
   (and later grew a welcome/form/situation entrance of its own). Here the form is a tile in
   `/try`, which already had a welcome, a choice of form, and a choice of situation. Nothing was
   added in front of it.
2. **Assisa's own engine asks the questions,** not the deployment's `ChoreographyState` parsers, so
   every answer is understood the way the rest of the product understands one, and the read-back
   card, the masking (`features/kiosk/reveal.ts`) and the audit trail apply as they do elsewhere.
3. **Two questions the deployment asked in one breath are asked separately.** The ID type and the ID
   number: the paper has a square for which ID and its own box for the number. The BVN and the ID
   number are never asked (they are secrets); the square records which ID the customer has.
4. **The address is asked in two steps** — street (and town) in the broad box, then the town or LGA
   in its own box, then the state. Asking all three at once loses the state.
5. **The date signed is written by Assisa** on the day the form is filled in, from the app's own
   knowledge; the customer is never asked what day it is. The paper's cells are still filled in the
   paper's order (DD MM YYYY).
6. **The form's wording is the product's own voice,** in English and in Nigerian Pidgin
   (`MERIDIAN_PIDGIN`), not the deployment's captions. The questions follow the paper's labels; the
   simpler words for each are checked against what a customer actually says (a band said as "500k to
   1.5M" is matched to the printed "₦500k – ₦1.5M").
7. **The screen owns no API keys or customer store.** In the staff app, it uses the same protected
   `/api/tts`, `/api/stt`, and `/api/understand` endpoints as the kiosk; its standalone Vercel app
   rewrites those requests to the staff service. The local deterministic parser still applies the
   final field writes, and BVN/ID numbers stay out of the AI understanding and listening requests.

Everything the deployment's form does — the exact coordinates, the two pages, the letter cells, the
ticked squares, the boxes left blank for the counter, the fixed sign date written in the right order
— is reproduced. Anything that could not be is written down above, not quietly redesigned.
