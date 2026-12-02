# Assisa

**Help without the form.** Assisa is an assisted-service layer for institutions. People explain what they need in their own words, by voice, text or touch. Assisa turns that into the institution's own form, staff review it, the customer confirms it, and it enters the institution's existing process.

> People shouldn't have to understand how an institution works in order to get help from it.

Our first focus is **bank branches**, starting with transaction complaints in Nigeria.

| | |
|---|---|
| **Website** | [assisa-site.vercel.app](https://assisa-site.vercel.app) |
| **Try the demo** | [assisa-staff.vercel.app/try](https://assisa-staff.vercel.app/try) (made-up details only) |
| **Status** | Working prototype on synthetic data. Preparing the first bank pilot. |

---

## How it works

1. **The customer explains.** They speak or type naturally, in English or Nigerian Pidgin, at a branch station or at the desk.
2. **Assisa organises.** It fills the institution's form from what was said, asks one plain question at a time for anything missing, and checks anything it is unsure of.
3. **Staff review.** A staff member sees the form fill in live, with the source of every value, and can correct anything.
4. **The customer confirms.** Assisa reads the details back; nothing moves on until the customer agrees.
5. **Handoff.** The request goes into the institution's existing workflow: a printed form the customer signs, or the institution's own system.

## Safeguards

- **People decide.** Assisa never decides validity, refunds, eligibility or identity results, and never submits on its own.
- **No secrets in the conversation.** Assisa never asks for or takes a PIN, OTP, password or card security code. It takes a BVN or NIN only when the bank's own form has that box: typed by default, masked, never sent to AI or the cloud voice, read back only as "ending 1234", and the customer can give it to staff instead. Identity checks stay with staff and the institution's own process.
- **Honest status.** A request shows as submitted only after the institution acknowledges it. Otherwise it is Pending or Failed, never guessed.
- **Nothing invented.** Missing details are asked for; every value shows whether the customer said it, Assisa understood it, or staff entered it.

## Repository

```
Assisa-2026/
├── apps/
│   ├── landing/        Public website (assisa-site)
│   ├── staff-app/      Staff console and the "Try the demo" space, with its API (assisa-staff)
│   └── form-first/     The form-first screen: one A4 bank form as the whole screen (assisa-form-first)
├── design-system/      Shared design tokens and the living style guide
├── docs/               Product requirements, project context, deployment guide
└── scripts/            Repository tools (CSS formatting)
```

| Part | Details |
|---|---|
| [`apps/landing`](apps/landing/README.md) | Multi-page site: product, solutions, security, pilot, FAQ, contact. |
| [`apps/staff-app`](apps/staff-app/README.md) | The assisted complaint flow end to end: conversation, live form, staff review, confirmation, printable form and a mock bank system. Voice in and out. Its "Try the demo" space (`/try`) also offers the bank's own A4 forms, among them the Meridian Trust account-opening form, drawn from the paper and filled in by conversation. |
| [`apps/form-first`](apps/form-first/README.md) | The A4 form as the whole screen: the drawn Meridian account-opening form, Assisa's cursor and camera, her nine questions, her read-back, and the staff desk that receives it. Chosen from `/try`'s tiles, which hand over to it at `/form-first/try`. |
| [`design-system`](design-system/README.md) | Colours, type and spacing tokens used by both apps. |

**Built with** React 19, TypeScript, Vite 8 and Vitest, as npm workspaces. Hosted on Vercel; the staff app's API runs as a Vercel Function.

## Getting started

**Requirements:** Node.js 22.13+ (or 24+), and npm. The PDF reader used for uploaded forms needs it.

```bash
npm install

npm run dev:landing -- --port 5175   # website     → http://localhost:5175
npm run dev:staff-app                # staff app   → http://localhost:5174
npm run dev:form-first               # form-first  → http://localhost:5176/form-first/
```

| Command (from the repo root) | What it does |
|---|---|
| `npm run build:landing` | Type-check and build the website |
| `npm run build:staff-app` | Type-check and build the staff app |
| `npm run build:form-first` | Type-check and build the form-first screen (also refreshes its source listing) |
| `npm test --workspace=vite-react-ts` | Run the form-first tests |
| `npm test --workspace=@assisa/staff-app` | Run the test suite |
| `npm run lint --workspace=@assisa/staff-app` | Lint (also for `@assisa/landing`) |
| `npm run format:css` | Format the stylesheets (one property per line) |

**API keys.** The staff app reads keys from `apps/staff-app/.env.local` (see `.env.example`). This file is git-ignored; never commit keys. To work without spending anything, run the staff app in practice mode:

```bash
cd apps/staff-app
VOICE_MOCK=1 OPENAI_API_KEY=disabled GEMINI_API_KEY=disabled npx vite --port 5178
```

## Quality

Every pull request runs the [CI checks](.github/workflows/ci.yml): stylesheet format, lint, the full test suite and every production build. The tests call no outside services and spend no API credit.

## Deployment

Both apps deploy to Vercel from `main`. Setup, environment variables and checks are in [docs/DEPLOY_VERCEL.md](docs/DEPLOY_VERCEL.md).

## Documentation

| Document | Purpose |
|---|---|
| [Project context](docs/PROJECT_CONTEXT.md) | Decisions, architecture and what's next |
| [Deployment guide](docs/DEPLOY_VERCEL.md) | Vercel setup for both apps |
| [Focused listening](docs/voice/FOCUSED_LISTENING.md) | How Assisa follows the customer's voice in a busy branch |
| [Names and slow lines](docs/voice/NAMES_AND_SLOW_LINES.md) | Getting names right, and a smooth voice on slow connections |

Product requirements, plans and business documents are kept privately, outside this repository.

## Contributing

1. Branch from `main` and open a pull request.
2. Keep product claims in line with the product requirements: no invented customers, results or certifications.
3. Use synthetic data only. No real customer data, bank integrations or identity providers until a pilot agreement says so.
4. Make sure the CI checks pass.

---

© 2026 Assisa. All rights reserved. Private and confidential.
