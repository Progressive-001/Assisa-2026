# Landing page claims audit

**Date:** 4 November 2026 · **Scope:** every security, privacy, submission and language claim on the public site (`apps/landing`), checked against the staff app prototype (`apps/staff-app`).

**Status key:**
- **Verified:** the prototype does this today. The evidence is in the code.
- **Bank-dependent:** true of the design, but it needs the institution's approval or integration for a pilot.
- **Planned:** not built yet. The site describes it as planned.

| Claim on the site | Where it appears | Evidence | Status |
|---|---|---|---|
| Assisa never asks for a PIN, password, OTP, BVN or NIN | Hero chip, Trust section, Security page, FAQ | The safety notice at the start (`features/assistant/agent.ts`, `SAFETY`). No question in the workflow asks for one (`data/workflow.ts`). | Verified |
| If a customer starts to share one, it is removed from the text before any AI step and they are warned | Trust card, Security page, FAQ | `redact()` runs first on every message (`features/assistant/understand.ts`). The reply is "Please don't share numbers like that with me. I've removed it to keep you safe." (`agent.ts`, `SENSITIVE_REPLY`). | Verified (typed and transcribed text) |
| Spoken audio reaches the speech-to-text provider before redaction | Trust card, Security page, FAQ | Cloud listening sends the WAV to `/api/stt`, which calls OpenAI (`server/voiceProxy.ts`). Redaction applies to the transcript afterwards. | Verified, and stated plainly |
| Voice goes live only after the institution approves the speech provider, data flow and retention | Trust card, Security page, FAQ | A pilot condition (PRD v1.2 §9, §17). No pilot approval exists yet. | Bank-dependent |
| Assisa does not keep recordings | FAQ | The listening code (`features/voice/stt/`) uses no storage. Audio is sent and then discarded. Only Assisa's own spoken lines without personal details are cached (`features/voice/keepable.ts`). The provider's own retention is covered by "retention terms". | Verified (Assisa's side) |
| Identity checks stay in the institution's own process, with staff | Trust card, Security page, FAQ | The identity step is a staff action that records only an opaque reference (`identity` phase; `IDV-mock-…`). Assisa never verifies identity itself. | Verified (simulated in the prototype) |
| Customer-confirmed before submission | Hero chip, How it works, Trust card | Submitting is blocked until the critical fields are confirmed (`features/request/fields.ts`, `blockers()`; tests in `tests/assistant/confirmation.test.ts`). | Verified |
| Assisa never decides validity, refunds or eligibility, and cannot submit on its own | Trust card | Only staff submit (`SendPanel`). The AI only reads messages, and its readings are checked by rules (`features/assistant/evidence.ts`). | Verified |
| "Submitted" only when the institution's system acknowledges it, and no reference is invented | Trust card, FAQ, hero preview | The status is Pending until the mock bank acknowledges, with Failed on error (`features/bank/mockBank.ts`). The hero preview says "nothing is submitted and no reference is created". | Verified (against the mock bank); real acknowledgement is bank-dependent |
| Nothing is sent twice | FAQ | Idempotency keys (`features/bank/mockBank.ts`). | Verified (mock bank) |
| Fails honestly: if the network or system is down, the request stays unsubmitted | FAQ | The mock bank returns Failed or Pending, and staff are told to use the existing process. | Verified (mock bank); bank-dependent |
| Every value keeps its source | Trust card, Modes section, Security page | Each field value stores a `source` (`types.ts`). | Verified |
| Every change is recorded in the audit trail | Trust card, Modes section, Security page | `addAudit()` on every change (`app/store/StoreProvider.tsx`). It is kept in app memory. The site says durable storage is for the pilot. | Verified (in memory); durable storage is planned |
| No core-system replacement; runs on existing devices in the browser | Hero chip, FAQ | A browser app over the institution's handoff. No core integration exists. | Verified (design) |
| English first; Pidgin, Yorùbá, Hausa and Igbo planned | Languages card, FAQ | English only in the prototype. The site labels the others "Planned". | Verified / Planned |
| Pilot figures: >90%, <1%, ≥30%, 11 weeks at most | Pilot card, Pilot page | PRD v1.2 §26. Labelled "Targets, not results" and "measured against an agreed baseline". | Targets only (correctly labelled) |
| Contact form | Contact page, home | The form doesn't send yet, and says so under the button and in the confirmation message. | Prototype, stated |

**No claim on the site implies:**
- a compliance certification. The footer and the Security page say "release requirements, not a certification";
- that Assisa verifies identity itself;
- a submission without the institution's acknowledgement.

**Still needs product-owner or bank sign-off:**
- the 30% staff-time target. It is kept as a PRD target and labelled "targets, not results";
- the speech provider for any pilot;
- where the contact form sends;
- ~~removing the "working name" notes~~ done 5 Nov 2026: Assisa is the final name.
