# `apps/form-first` — the form-first app

The bank form *is* the screen. A drawn A4 Meridian Trust Bank account-opening form sits on the desk,
and Assisa fills it in with you: nine questions, a ballpoint-blue cursor that moves to each box, a
read-back, and a staff copy that holds the finished values and nothing of the conversation.

This app is a **standalone reproduction** of the agent deployment
`assisa-form-first-u9bh.arcada.app`, rebuilt from that deployment's own source listing. It is not part
of `apps/staff-app`: it has its own `package.json`, its own `vercel.json`, no server, no API keys and
no AI call of any kind. Where anything in this repository disagreed with the deployment, the
deployment won; `docs/FORM_FIRST_APP.md` records what it is and lists every deliberate divergence.

## Run it

```bash
npm install
npm run dev:form-first        # → http://localhost:5173
npm run build:form-first      # type-check, refresh the source listing, build
npm test --workspace=vite-react-ts
npm run lint --workspace=vite-react-ts
```

Two routes: `/try` (the form) and `/staff` (the staff copy). `/` redirects to `/try`.

## What is on screen

- **`/try`** — the A4 form (595 × 842 units, two pages) with numbered section bars, character cells,
  tick boxes, the NDC/NDPA notices and the hatched *For Bank Use Only* block. Assisa's caption floats
  at the top, the listening line, the Caveat suggestion and the 58 px input pill at the bottom. Read
  it aloud, switch English ↔ Pidgin, switch light ↔ dark, upload a PDF form, reset, or open the staff
  copy.
- **`/staff`** — the dark console: confirmed forms, which fields the customer corrected, the values
  themselves, and the BVN masked to its last three digits until a staff member reveals it. It holds no
  conversation, because none is stored.

Nine steps in order: account type, full name, date of birth, BVN (never spoken, never shown in a
caption), ID, contact and address, occupation and income, services, signature and the fixed sign date
`30/11/2026`. Every answer is parsed by a deterministic function in `src/data/bankForm.ts`; there is
no model in the loop, so the same words always fill the same boxes.

## Files

```
src/
├── App.tsx                     two routes
├── types/form.ts               field, step, choreography and staff-record types
├── data/bankForm.ts            the 37 fields with their exact coordinates, the 9 steps and their parsers
├── lib/
│   ├── choreography.ts         phases, timings, captions, privacy-safe read-back
│   ├── camera.ts               page layout and the pan/zoom camera
│   ├── pdfFormLoader.ts        uploaded PDFs → fields and steps (self-hosted pdf.js worker)
│   ├── speech.ts               one cached voice, browser speech recognition
│   ├── submissionStore.ts      the one localStorage key the staff copy reads
│   └── __tests__/              the choreography tests
├── components/                 cursor, form page, PDF page, stage, floating controls
└── pages/                      TryPage, StaffPage
scripts/
├── verify_playwright.py        the reference's acceptance script (preview server + browser matrix)
└── source-listing.mjs          writes public/assisa-source-code.txt, the app's own source download
```

`public/assisa-source-code.txt` is part of the app: the details menu offers it as *Download source
code*. It is regenerated from the files above on every build, so it can never drift from the code.
