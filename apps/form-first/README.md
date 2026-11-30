# `apps/form-first` — the form-first app

The bank form *is* the screen. A drawn A4 Meridian Trust Bank account-opening form sits on the desk,
and Assisa fills it in with you: sixteen questions asked one at a time, a ballpoint-blue cursor
that moves to each box, a read-back. Answers stay in the active form session; this app does not save
a staff copy or conversation.

This app is a standalone front-end reproduction of the form-first pilot. It has no API keys of its
own: speech, listening, and answer understanding go through the staff app's protected `/api/tts`,
`/api/stt`, and `/api/understand` services. The staff app mounts it at `/form-first` on the same
origin; the standalone Vercel project rewrites `/api/*` to the staff app so the same pilot engines are
used there too. Question speech does not silently switch to the browser voice. Sensitive read-back
stays on the device, and sensitive numbers are not sent to the listening or understanding services.

## Run it

```bash
npm install
npm run dev:staff-app        # voice/listening/understanding API on http://localhost:5173
npm run dev:form-first       # form-first at http://localhost:5176/form-first/try
npm run build:form-first     # type-check and build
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
`30/11/2026`. Answers first pass through the staff app's understanding service when the field is
non-sensitive; the local deterministic parser in `src/data/bankForm.ts` remains the final writer and
safe fallback, so the model never writes directly to the form.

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
│   ├── speech.ts               OpenAI question playback; on-device private read-back
│   ├── voiceEngine.ts          microphone capture, OpenAI transcription and answer understanding
│   └── __tests__/              the choreography tests
├── components/                 cursor, form page, PDF page, stage, floating controls
└── pages/                      TryPage
scripts/
└── verify_playwright.py        the reference's acceptance script (preview server + browser matrix)
```
