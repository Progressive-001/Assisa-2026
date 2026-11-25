# @assisa/landing — Landing / Pilot Pitch Page

**Status: BUILT (v0.1, 28 Oct 2026) — build step 2, on our stack.**

Vite + React + TypeScript. Shared tokens come from `@assisa/design-system`
(`design-system/`); this app must never redefine brand colours or fonts locally.

```bash
# from the repo root
npm install
npm run dev:landing -- --port 5175
npm run build:landing      # type-check + production build

# or, from apps/landing
npm run dev -- --port 5175
```

## Calls to action: try first

- **Try the demo** (header, hero) opens the guest space in the staff app (`TRY_DEMO_URL` in
  `src/app/config.ts`: the staff app's address + `try`; set `VITE_STAFF_APP_URL` per deployment).
  Visitors try the real assistant for a few minutes with made-up details, then can plan a trial.
- **Plan a trial** (every page's main button) leads to the Contact page.
- The home page ends with the key questions (FAQ), starting with "Can we try Assisa Agent before we commit?".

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

## Code map (`src/`)

Same layout as the staff app: what the page shows lives in `ui/`, in atomic-design layers.

| Path | What it is |
|---|---|
| `app/` | `App.tsx` (path → screen), `router.ts` (tiny hand-written router), `toast.ts`, `config.ts` (staff-app link). |
| `ui/atoms/` | `Link`, `ArrowIcon`, `NavIcon`, `BrandMark`, `DemoToast`. |
| `ui/molecules/` | The inner-page system: `PageHero`, `SectionHead`, `CardGrid`, `PageEnd`; plus `ContactForm`, `StatusFlow`, `StackedDeck`, `BrandLogo`. |
| `ui/organisms/` | `SiteLayout`, `SiteHeader` (mega-menu), `SiteFooter`, and the home-page sections. |
| `ui/screens/` | One file per page: Landing, AssisaAgent (the product's page, `/products/assisa-agent`; the old `/product` still leads there), Solution, Security, Pilot, Company, SimpleScreens (FAQ, Contact, 404). |
| `data/` | All copy and lists: `landingContent.ts`, `siteNav.ts`, `solutions.ts`, `products.ts` (Assisa is the company; its products are listed here, and the menu and footer are built from them). |
| `lib/hooks/` | `useInView`, `useSpotlight`, `usePrefersReducedMotion`. |
| `styles/` | `index.css` imports the rest in order: `base/` (themes, basics), `home/` (home page), `site/` (navigation, inner-page system), `pages/` (inner pages). Run `npm run format:css` from the repo root after editing. |

The staff-app prototype lives in `apps/staff-app/`.
