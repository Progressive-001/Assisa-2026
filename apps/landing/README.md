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
  Visitors try the real assistant for a few minutes with made-up details, then can discuss a pilot.
- **Discuss a pilot** (every page's main button, and the one name for this action) leads to the Contact page.
- The home page shows two short questions with a link to the FAQ, and ends on a "Discuss a pilot" call to action.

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

## Pages, share previews and headers

- **One list of pages**: `src/data/pages.ts`. Add a page there (address, screen, title, description)
  and give its screen a loader in `src/app/pages.ts`. The build (`scripts/site-pages.ts`, run from
  `vite.config.ts`) then writes that page its own HTML file, with its own title, description,
  canonical link and share-preview tags, and adds it to `sitemap.xml`. Any address not in the list
  is answered with `404.html` and the status 404.
- **Pages that were removed** are listed in `MOVED_PAGES` in the same file, with where each one goes now,
  and have the same redirect in `vercel.json`. `npm run check:links --workspace=@assisa/landing` fails if the
  two differ, if a redirect goes nowhere, or if any internal link in the code points at an address that is not
  a page (after a build, it also checks `dist/` and `sitemap.xml`).
- **The site's address** is written once, in `src/data/site.ts` (`SITE_ORIGIN`). When the domain
  changes, change it there; the staff app's `SITE_ORIGINS` setting and the root README's link name
  the address too.
- **Speed**: each page's code is fetched on its own, and the home page's demo (the staff app's
  kiosk and its stylesheet, `styles/home/kiosk-real.css`) only when the visitor scrolls near it.
  Import the stage as `./stageshow/kit/stage`, not through `./stageshow/kit`, which brings the whole kit.
- **Security headers** are in `vercel.json`. The build checks the Content-Security-Policy against
  what it built: if the small script inside `index.html` changes, or `VITE_STAFF_APP_URL` is an
  address the policy does not allow, the build stops and says what to put in `vercel.json`.

## Code map (`src/`)

Same layout as the staff app: what the page shows lives in `ui/`, in atomic-design layers.

| Path | What it is |
|---|---|
| `app/` | `App.tsx` (the shell around every page), `pages.ts` and `PageView.tsx` (address → screen; each screen's code is fetched on its own), `router.ts` (tiny hand-written router), `config.ts` (staff-app link). |
| `ui/atoms/` | `Link`, `ArrowIcon`, `NavIcon`, `BrandMark`. |
| `ui/molecules/` | The inner-page system: `PageHero`, `SectionHead`, `CardGrid`, `PageEnd`; plus `ContactForm`, `StatusFlow`, `StackedDeck`, `BrandLogo`. |
| `ui/organisms/` | `SiteLayout`, `SiteHeader` (mega-menu), `SiteFooter`, and the home-page sections. |
| `ui/screens/` | One file per page: Landing, AssisaAgent (the product's page, `/products/assisa-agent`; it also holds what were "The conversation" and "Filing & tracking"), Solutions (banking in full, the other sectors as a strip), Security, Pilot, Company, SimpleScreens (FAQ, Contact, 404). |
| `data/` | `pages.ts` (every page: address, screen, title, description) and `site.ts` (the site's public address, the contact email, the share image); and all copy and lists: `landingContent.ts`, `siteNav.ts`, `solutions.ts`, `products.ts` (Assisa is the company; its products are listed here, and the menu and footer are built from them). |
| `lib/hooks/` | `useInView`, `useSpotlight`, `usePrefersReducedMotion`. |
| `styles/` | `index.css` imports the rest in order: `base/` (themes, basics), `home/` (home page), `site/` (navigation, inner-page system), `pages/` (inner pages). Run `npm run format:css` from the repo root after editing. |

The staff-app prototype lives in `apps/staff-app/`.
