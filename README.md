# Assista-2026

**Assista** (working name) — an assisted-service platform that lets bank customers explain
complaints naturally by voice, text, or staff help instead of filling complex forms.
Staff-reviewed, customer-confirmed, accessibility-first.

> People shouldn't have to understand how an institution works in order to get help from it.

**Repo:** [Progressive-001/Assista-2026](https://github.com/Progressive-001/Assista-2026) (private)
**Status (28 Oct 2026):** PRD v1.2 consolidated · Design System v0.1 built · No app code yet.

## Repository map

```
Assista-2026/
├── README.md                  ← you are here (project home)
├── design-system/             ← 1️⃣ DONE (v0.1): tokens + components + style guide
│   ├── index.html                 open this for the living style guide
│   ├── tokens.css                 CSS custom properties (source of truth)
│   ├── tailwind.theme.css         Tailwind v4 @theme tokens
│   └── tokens.json                platform-neutral token export
├── apps/
│   ├── landing/               ← 2️⃣ NEXT (on instruction): landing / pilot pitch page
│   └── staff-app/             ← 3️⃣ LATER (on instruction): staff-app prototype
└── docs/
    ├── prd/                       Assista_PRD_v1.2.md is the CURRENT baseline
    └── deliverables/              Addendum, user stories/backlog, one-page pilot summary
```

## Build order (agreed)

1. **Design system** — tokens, components, style guide. ✅ Done (Hybrid Linear: dark
   precision staff console + light accessible customer screens).
2. **Landing / pilot pitch page** — only when instructed; must use the design-system tokens.
3. **Full staff-app prototype** — only when instructed; same tokens.

## Parked (do not action until instructed)

- Offline / language / handoff alignment of the PRD deliverables against v1.2.
- Any live bank integration, identity provider, or real customer data. Prototype work uses
  synthetic data and mock adapters only (see PRD v1.2 §§19, 22).

## Key documents

| Document | Where |
|---|---|
| PRD v1.2 (current baseline) | `docs/prd/Assista_PRD_v1.2.md` |
| PRD v1.1 (superseded, sensitive-identity update) | `docs/prd/Assista_PRD_v1.1_updated.md` |
| PRD v1.1 Addendum | `docs/deliverables/01_Assista_PRD_v1.1_Addendum.docx` |
| MVP user stories + acceptance criteria | `docs/deliverables/02_Assista_MVP_User_Stories_and_Acceptance_Criteria.docx` |
| Backlog (Jira/Linear import) | `docs/deliverables/02b_Assista_MVP_Backlog_Jira-Import.xlsx` |
| One-page bank pilot summary | `docs/deliverables/03_Assista_One-Page_Executive_Summary_Bank_Pilot.pdf` |

## Push to GitHub (from your computer — Arena has no GitHub login)

Remote `origin` and branch `main` are already set in this repo:

```bash
cd Assista-2026
git push -u origin main
```
