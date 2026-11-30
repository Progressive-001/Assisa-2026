# `apps/form-first` — the form-first app

The bank form *is* the screen. A drawn A4 Meridian Trust Bank account-opening form sits on the desk,
and Assisa fills it in with you: sixteen questions asked one at a time, a ballpoint-blue cursor
that moves to each box, a read-back. Answers stay in the active form session; this app does not save
a staff copy or conversation.

This app is a **standalone reproduction** of the agent deployment
`assisa-form-first-u9bh.arcada.app`. It is not part
of `apps/staff-app`: it has its own `package.json`, its own `vercel.json`, no server, no API keys and
no AI call of any kind. Where anything in this repository disagreed with the deployment, the
deployment won; `docs/FORM_FIRST_APP.md` records what it is and lists every deliberate divergence.

## Run it

```bash
npm install
npm run dev:form-first        # → http://localhost:5173
npm run build:form-first      # type-check and build
npm test --workspace=vite-react-ts
npm run lint --workspace=vite-react-ts
```

The only route is `/try` (the form). `/` and unknown routes redirect to `/try`.

## What is on screen

- **`/try`** — the A4 form (595 × 842 units, two pages) with numbered section bars, character cells,
  tick boxes, the NDC/NDPA notices and the hatched *For Bank Use Only* block. Assisa's caption floats
  at the top, the listening line, the Caveat suggestion and the 58 px input pill at the bottom. Read
  it aloud, switch English ↔ Pidgin, switch light ↔ dark, upload a PDF form, or reset. The form data
  is not persisted for a staff console.

Sixteen questions in order: account type, full name, date of birth, BVN, ID type, ID number, phone,
email, street address, city/LGA, state, occupation, income band, opening deposit, services, and
signature. Contact and income details are asked separately; each suggestion contains only the answer
to the current question. The BVN is never shown in a caption or read back. The fixed sign date is
`30/11/2026`. Every answer is parsed by a deterministic function in `src/data/bankForm.ts`; there is
no model in the loop, so the same words always fill the same boxes.

## Files

```
src/
├── App.tsx                     form route and redirects
├── types/form.ts               field, step and choreography types
├── data/bankForm.ts            the 37 fields with their exact coordinates, the 16 questions and parsers
├── lib/
│   ├── choreography.ts         phases, timings, captions, privacy-safe read-back
│   ├── camera.ts               page layout and the pan/zoom camera
│   ├── pdfFormLoader.ts        uploaded PDFs → fields and steps (self-hosted pdf.js worker)
│   ├── speech.ts               one cached voice, browser speech recognition
│   └── __tests__/              the choreography tests
├── components/                 cursor, form page, PDF page, stage, floating controls
└── pages/                      TryPage
scripts/
└── verify_playwright.py        the reference's acceptance script (preview server + browser matrix)
```
