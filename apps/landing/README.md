# @assista/landing — Landing / Pilot Pitch Page

**Status: BUILT (v0.1, 28 Oct 2026) — build step 2, on our stack.**

Vite + React + TypeScript. Shared tokens come from `@assista/design-system`
(`design-system/`); this app must never redefine brand colours or fonts locally.

```bash
# from the repo root
npm install
npm run dev:landing -- --port 5175
npm run build:landing      # type-check + production build

# or, from apps/landing
npm run dev -- --port 5175
```

## Content discipline (from PRD v1.2 — do not weaken)

- It proposes a **pilot**; it never claims a live or certified banking product.
- Pilot targets (>90%, >95%, <1%, ≥30%, 100%) are labelled **targets vs. a measured
  baseline**, not results.
- Languages: English is the baseline; Pidgin/Yoruba/Hausa/Igbo are **gated on evaluation**,
  never promised "at launch".
- Integration: the bank-approved handoff (staff-mediated / secure export / API) — the page
  never promises an API or an export the bank has not approved.
- BVN/NIN: only via the bank-approved secure handoff; never through AI. PIN/OTP: never
  requested.
- Submission honesty: "Submitted" only after bank acknowledgement; no invented references.
- The contact form is a **demo** — it sends nothing and says so on the page.

Next build step (only on instruction): `apps/staff-app/` full prototype.
