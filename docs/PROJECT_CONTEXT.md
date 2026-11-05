# Assisa: project context and where we are

_Last updated: 29 Oct 2026. Paste or upload this file to bring an AI assistant up to speed._

## 1. What the product is

**Assisa** (formerly "Assista"; see §8) is an assisted-service layer for institutions. A customer says what they need in their own words, by voice, text or touch, with a staff member beside them. Assisa fills in the institution's form, reads it back, and the customer confirms. The confirmed request then goes into the institution's existing systems.

- **Vision line:** "People shouldn't have to understand how an institution works in order to get help from it."
- **Positioning:** any institution that runs on forms (banks, healthcare, government, insurance, telecoms, utilities, education). **Banking is the first pilot**; the other sectors are "Planned".
- **MVP (from PRD v1.2):**
  - one bank-approved complaint-intake workflow, used by trained staff;
  - runs in the browser on the branch's existing laptops, desktops and tablets;
  - English first;
  - online only;
  - must fail safely.
- **The pilot:**
  - 2–3 branches and 1 request type;
  - runs 11 weeks: 2 weeks set-up, 8 weeks live, 1 week to decide;
  - measured against the current process.
  - The pilot targets are targets, not results.

**Hard product boundaries (never contradict these in copy or code):**
- It never replaces staff or core systems, never makes financial decisions, and never submits without customer confirmation.
- BVN/NIN never pass through the AI conversation. They go only through a bank-approved secure handoff.
- A request shows as **Submitted** only after the institution's system acknowledges it. Otherwise it stays **Pending**, or shows **Failed** (not sent, never duplicated).
- Raw audio is not kept by default.
- All demo data is synthetic and labelled as such. No real customers, no invented results.

**Source of truth:** PRD v1.2 (`docs/private/prd/Assisa_PRD_v1.2.md`; private, kept on the owner's computer and never pushed). Wherever another source differs, v1.2 wins. The old deliverables in `docs/private/deliverables/` predate v1.2, and updating them to match is on hold until requested.

## 2. Repo layout

```
Assisa-2026/
├─ design-system/      @assisa/design-system: tokens.css, tokens.json, tailwind.theme.css ("Hybrid Linear" style)
├─ apps/
│  ├─ landing/         Marketing site: Vite + React 19 + TypeScript  ← where the work is
│  └─ staff-app/       Staff console prototype (dev port 5174): app/ · features/ · ui/{atoms,molecules,organisms,screens} · styles/
└─ docs/
   ├─ voice/           how listening and names work
   └─ private/         PRDs, plans, deliverables (git-ignored: on the owner's computer only)
```

npm workspaces live at the root. The root has no `start` script.

```bash
npm install
npm run dev:landing       # landing site
npm run dev:staff-app     # staff app on http://localhost:5174
npm run build:landing
# or, inside apps/landing:  npm run dev | npm run build | npm run lint
```

**Checks that must pass, run from `apps/landing`:**

```bash
npx tsc -b && npx oxlint src && npx vite build
```

**Tooling:** the linter is oxlint, not ESLint. There's no router library and no CSS framework in the landing app. Don't add dependencies unless they're really needed.

## 3. Landing site architecture (`apps/landing/src`)

| Area | Files |
|---|---|
| Routing | `app/router.ts`: a small hand-written router. It has `usePathname`, `navigate()` (scrolls to `#hash`, focuses `#main`) and `usePageTitle`. `ui/atoms/Link.tsx` handles clicks. `app/App.tsx` maps each path to a screen, inside `<div className="page-anim" key={path}>`, which gives an opacity-only fade. |
| Layout | `ui/organisms/SiteLayout.tsx` (header, main, footer, toast provider), `SiteHeader.tsx` (mega-menu and phone menu), `SiteFooter.tsx` |
| Nav data | `data/siteNav.ts`: Product, Solutions, Pilot, Resources, Company. "Sign in" goes to the staff app via `config.ts` → `STAFF_APP_URL`. |
| Content data | `data/landingContent.ts` (FAQs in 4 groups, metrics, steps…), `data/solutions.ts` (7 sectors) |
| Pages | `ui/screens/`: Landing (`/`), Product, Solution (`/solutions`, `/solutions/:sector`), Security, Pilot, Company, and SimpleScreens (FAQ, Contact, 404) |
| Styles | `styles/index.css` imports, in order: `base/` (themes, basics), `home/` (home page), `site/` (nav, mega-menu, inner-page system, status flow), `pages/` (inner pages). One property per line; `npm run format:css` keeps it that way. |
| Components | Atomic design under `ui/`: `atoms/`, `molecules/`, `organisms/`, `screens/`. Hooks in `lib/hooks/`. Same layout as the staff app. |

**Routes:** `/`, `/product`, `/solutions`, `/solutions/banking` (plus the other sectors), `/security`, `/pilot`, `/company`, `/faq`, `/contact`, and a 404 page.

### Inner-page system: every page uses the same 5 parts, in this order
1. **`PageHero`**: breadcrumb (always starts with **Home**), status badge, title, intro, primary button and ghost button.
2. **`SectionHead`**: short title plus one intro line, for every section.
3. **`CardGrid`**: the single feature-card style. Each card has a label, a title, an optional body or list, and the spotlight hover. It comes in 2, 3 or 4 columns.
4. **`.tile`**: the quieter surface, used for rows and lists.
5. **`PageEnd`**: an "Up next" tile plus a call to action. The default call to action is "Book a pilot session" → `/contact`.

### Content rules
- **One full version per topic, on one page.** The home page holds the short version of everything, and each short version links to its full page. Don't repeat full sections across pages.
- **Where each topic lives in full:**

  | Topic | Full version on | Short version |
  |---|---|---|
  | Live demo | Home hero | Product page links back to it |
  | How it works, 5 steps | Product | Home shows 3 steps |
  | Staff and customer screens | Product | none |
  | Pilot facts and timeline | Pilot page | Home `PilotTeaser` |
  | FAQ | FAQ page, grouped | Pilot page shows only pilot questions |
  | Safeguards | Security | One line on each industry page |
  | Other sectors | Solutions overview | none |

- **Headings are short**, about five words, plain, and readable at a glance, such as "Works for every customer." or "The 11-week timeline." Detail goes in the intro line.
- **Guided path:** every page ends with "Up next": Home → Product → Banking → Security → Pilot → Company → Contact, and Contact leads back to Home.
- **Honest copy:** say "first pilot", not "live". Mark targets as "Targets, not results".

### Notable components
- **`HeroDemo`**: the live agent demo on the home hero, using synthetic data.
- **`StatusFlow`** (Product page, "Works with your systems."):
  - a flow chart, Draft → (customer confirms, then staff submit) → Pending → Submitted / Rejected / Failed;
  - the branch arrows are drawn in SVG from the boxes' measured positions (ResizeObserver), so they stay aligned at any width;
  - at 1100px and below, it stacks vertically.
- **`PilotTeaser`**: the home pilot card. One half shows the scope (2–3 / 1 / 11) and a timeline bar; the other half shows the three targets.
- **Scroll snap:** sections snap with `proximity`, and the scroll padding allows for the 68px header.
- **Accessibility:**
  - every animation respects `prefers-reduced-motion`;
  - the menus work by keyboard (Escape, ArrowDown);
  - the phone menu locks the page scroll while it's open.

## 4. Git and PR state

| Branch | What it holds | Status |
|---|---|---|
| `main` | design system, project structure | base |
| `feat/landing-premium-redesign` | premium redesign, live agent demo, positioning across sectors (`125537e`) | pushed |
| `feat/site-navigation-pages` | multi-page site, mega-menu, new pages (`198e72d`) | pushed; the PR goes to `main` (check whether it's open or merged) |
| `feat/landing-consistency-and-flow` | page system, guided flow, one full version per topic, short headings, pilot card redesign, status flow chart (`af85b78`) | pushed; the PR targets `feat/site-navigation-pages` |

**Rules for commits and PRs:**
- Commit or push only when asked.
- Create a new branch rather than working on `main`.
- Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- PR descriptions end with `🤖 Generated with [Claude Code](https://claude.com/claude-code)`.

## 5. Done so far
- Design system v0.1 (tokens and style guide).
- Landing site:
  - premium dark design, live agent demo, sectors strip;
  - home sections: problem, how it works, accessibility, trust, pilot, contact.
- Multi-page site: mega-menu, phone menu, footer, 9 page types, 404.
- Consistency pass:
  - the shared page system;
  - repeated content removed;
  - the FAQ grouped;
  - Home reachable everywhere;
  - headings shortened;
  - the pilot card and the status flow chart redesigned.
- Tested in headless Chrome at 500, 1200, 1440 and 1906px:
  - navigation, Back/Forward, section links and menus all work;
  - no horizontal overflow and no console errors.

## 6. Next up
1. **Register the brand** (see §8): the CAC company name, trademarks, domains and social handles.
2. **Review the PRD v1.3 proposal** (`docs/private/prd/Assisa_PRD_v1.3_proposal.md`), which adds two things:
   - **Printable form handoff:** Assisa fills the institution's own form, it's printed, and the customer signs it by hand. This is now Option 1 on the Product page.
   - **Form upload:** institutions add their forms by upload, and a person approves the field mapping.

   It also lists the business-model questions and a discovery checklist. A self-serve public version is parked.
3. **Staff app prototype: built, with a conversational assistant and natural voice.** The customer talks with Assisa (voice, text or tap); staff watch the bank's form fill in. Speaking: OpenAI's expressive voice (default; paid per use, instructions for tone and a Nigerian English accent) or Google Gemini (free but only a few messages a day), no fallback voice; listening: OpenAI's gpt-transcribe (default), the browser's service, or Whisper (private). Automated tests never spend API credit (sound off, or VOICE_MOCK=1 practice mode). See `apps/staff-app/README.md`. Next: demos and usability sessions, then decide what a real backend needs.
4. **Contact form:** it's a demo only and shows a toast. It needs a real endpoint before launch.
5. **Bring the old deliverables (`docs/private/deliverables/`) in line with PRD v1.2**, which is on hold until requested.
6. **Deployment:** decide on hosting and set `VITE_STAFF_APP_URL` for each environment (see `apps/landing/.env.example`).

## 7. How to help well on this project
- **The audience:** decision-makers at banks and other institutions (operations, compliance, security). Keep the language plain and concrete, and avoid hype.
- **Private documents:** PRDs, plans and deliverables live in `docs/private/` (git-ignored). Never commit them or move them back into the tracked docs.
- **Product claims:** every claim must match PRD v1.2. Never invent customers, results, certifications or integrations.
- **Pages:** new or changed pages must use the five-part page system and follow the one-full-version rule.
- **Code style:** keep components small and typed, use the atomic folders, and keep text in `data/` where it's shared. There are no new CSS frameworks; use the existing tokens from `@assisa/design-system`.
- **Before calling a change done:** run `tsc`, `oxlint` and `vite build`, and check the result at phone width (about 500px) and desktop width.

## 8. Brand name: Assisa
**Final name: Assisa** (decided 5 Nov 2026), for the product and the company. It reads as "assist" + "-a": she assists, which fits Assisa speaking as "she". It replaced "Assista", which is already used by Assista AI (an AI-agent startup, assista.us); "Asista" (customer-support software, India) and "Assistra" (an AI product-management tool) are taken too.

**Where it's used:** the repo name (`Assisa-2026`, renamed 5 Nov 2026), all site copy, page titles, the logo, the staff app, the design-system guide, the READMEs, the PRDs (`docs/private/prd/`) and the package names (`@assisa/*`). The "working name" notes are gone from the site.

**Where "Assista" stays:**
- the old deliverables in `docs/private/deliverables/`, which predate v1.2 and are kept as they are.

**Still to do (checks, not guarantees; not legal advice):**
- a web search (Oct and Nov 2026) found no tech company named "Assisa"; the closest are **ASISA**, a Spanish health insurer (matters if we expand into healthcare), and a small Belgian company named ASSISA;
- register or check: the CAC company name (e.g. "Assisa Technologies Ltd"), trademarks (Nigeria and WIPO, classes 9 and 42), domains (assisa.com / .ai / .ng) and social handles.
