# @assista/staff-app — Staff Application

**Status: SCAFFOLD ONLY (28 Oct 2026). The full prototype is build step 3, on instruction.**

Vite + React + TypeScript shell with the Hybrid Linear staff console applied, so step 3
starts from working tooling instead of a blank page. The scaffold deliberately uses
placeholder counts ("—") and a disabled **New assisted request** button — it must not
look like a working product.

```bash
# from the repo root
npm install
npm run dev:staff-app       # http://localhost:5173 (or next free port)
npm run build:staff-app

# or, from apps/staff-app
npm run dev
npm run build
```

Step 3 will implement (PRD v1.2): mock staff login → branch dashboard → notice/choice →
identity-gate mock → voice/text/touch intake → extraction with confidence flags → staff
review → customer read-back/confirmation → submission states (Draft / Pending / Submitted /
Rejected / Failed), using **synthetic data and a mock bank adapter only**. No PIN/OTP is
ever requested; BVN/NIN appears only as a mocked bank-approved secure handoff.

Backend: separate repository (Node.js + TypeScript REST API, PostgreSQL) — this frontend
must only ever talk to it over the documented REST contract, never directly to a database.
