# Assista-2026

**Assisa** (working name) — an assisted-service platform that lets bank customers explain
complaints naturally by voice, text, or staff help instead of filling complex forms.
Staff-reviewed, customer-confirmed, accessibility-first.

> People shouldn't have to understand how an institution works in order to get help from it.

**Repo:** [Progressive-001/Assista-2026](https://github.com/Progressive-001/Assista-2026) (private)
**Status (30 Oct 2026):** PRD v1.2 consolidated · Design System v0.1 built · Landing site
built · Staff app prototype built (synthetic data, mock bank).

## Repository map

```
Assista-2026/
├── README.md
├── package.json               ← npm workspaces and app commands
├── package-lock.json
├── design-system/              ← shared tokens + living style guide
│   ├── index.html
│   ├── tokens.css
│   ├── tailwind.theme.css
│   ├── tokens.json
│   └── package.json
├── apps/
│   ├── landing/                ← pilot pitch page
│   └── staff-app/              ← staff prototype (synthetic data, mock bank)
└── docs/
    ├── prd/                    Assista_PRD_v1.2.md is the current baseline
    └── deliverables/           historical addendum, stories/backlog, pilot summary
```

## Build order (agreed)

1. **Design system** — tokens and style guide. ✅ Done (Hybrid Linear: dark precision staff
   console + light accessible customer screens).
2. **Landing / pilot pitch page** — ✅ Built; uses shared design-system tokens.
3. **Staff-app prototype** — ✅ Built: one complete assisted complaint flow on synthetic data,
   with a mock bank system and a printable form. See `apps/staff-app/README.md`.

## Development

Run these commands from the repository root after `npm install`:

```bash
npm run dev:landing -- --port 5175
npm run build:landing
npm run dev:staff-app
npm run build:staff-app
```

The landing app keeps its page composition in `apps/landing/src/screens/` and reusable
UI in `apps/landing/src/components/atoms`, `molecules`, and `organisms`. App-specific
styles remain in each app; shared design tokens live in `design-system/`.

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
