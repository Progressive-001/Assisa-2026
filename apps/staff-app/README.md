# apps/staff-app — Staff Application Prototype

**Status: NOT BUILT YET — build step 3, only on explicit instruction.**

Purpose: interactive MVP prototype of the staff-operated complaint-intake app from PRD
v1.2 (`docs/prd/Assista_PRD_v1.2.md`): login → dashboard → notice/consent → identity gate
→ voice/text intake → extraction → review → customer read-back/confirmation → submission
states (Draft / Pending / Submitted / Rejected / Failed).

Hard constraints inherited from the design system and PRD:
- Mode A staff UI: dark Linear console (tokens in `/design-system`).
- Mode B customer screens: light, ≥18px text, ≥56px touch targets.
- Synthetic data + mock bank/identity adapters only. Never request PIN/OTP; BVN/NIN only
  via the bank-approved secure handoff (mocked in prototype).
- A request is "Submitted" only after a (mock) downstream acknowledgement.

This file exists so the folder is versioned. Replace it with the real app when built.
