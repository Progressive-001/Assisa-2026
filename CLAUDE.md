# Assisa: working notes

Assisa Technologies builds assisted service for institutions, starting with bank branches in Nigeria. Its first product, **Assisa Agent**, lets a customer explain what they need (English or Nigerian Pidgin, by voice, text or touch) and fills in the bank's own form. Staff review it, the customer confirms it, and it enters the bank's process. It is a working prototype on synthetic data. The [README](README.md) has the full picture.

## Where things live

npm workspaces; React 19, TypeScript, Vite, Vitest. Hosted on Vercel from `main`.

| Path | What it is |
|---|---|
| `apps/landing` | Public website |
| `apps/staff-app` | Staff console, kiosk, `/try` demo. Screens in `src/features/<area>`, API in `server/`, tests in `tests/<area>` |
| `apps/form-first` | The form as the whole screen, mounted in the kiosk and `/try`. Its workspace name is `vite-react-ts`. Read `docs/FORM_FIRST_APP.md` first |
| `apps/film` | The films (Remotion). Media is git-ignored, so a clone does not have it |
| `design-system` | Shared tokens (`tokens.css`, `tokens.json`) and the style guide (`index.html`) |
| `docs` | Public docs: `PROJECT_CONTEXT.md`, `DEPLOY_VERCEL.md`, `voice/` |
| `docs/private` | PRDs, plans, specs, audits, handovers. Git-ignored: never commit |

## How work is split between models

1. **Plan with Opus, reviewed by Fable.** Opus reads what is needed, decides the approach, and writes short steps with the files and the checks for each. A Fable agent (`model: "fable"`) then reviews the plan for gaps and risks before anything is built.
2. **Build with a lower model**: Sonnet for code, Haiku for mechanical work (renames, moves, formatting). Hand it the plan as one focused agent (`model: "sonnet"` or `"haiku"`).
3. **Verify with Opus and Fable** before anything reaches the owner.
   - Opus reads the whole diff against the plan, runs the checks below, and tries the change in the browser in practice mode.
   - A Fable agent separately reviews the diff for bugs and quality. Give it the code and the plan, not Opus's conclusions.
   - Both judge against these rules: clear, small, tested, CSS format, plain words, no paid calls, no secrets.
   - Fix or send back what falls short. Never report work as done until both passes are complete.

One agent at a time: the reviews run between the steps, never in parallel.

## Standing rules

**Cost**
- No paid API calls (OpenAI, Gemini or any other metered service) in tests or checks. Listening is paid too. Only the owner spends credit, so never run `voice:record` or `voice:compare` without being asked.
- Small, achievable tasks and short replies. One agent at a time; never agents in parallel.
- Skip `.claude/`, `node_modules/` and `dist/` in every search. `.claude/` may hold full copies of the project.

**Safety**
- Never read or print `.env*` files (`.env.example` is fine). Synthetic data only.
- Product claims match the PRD: no invented customers, results or certifications.
- Assisa never asks for or takes a PIN, OTP, password or card security code, and never submits on its own. It takes a BVN or NIN only when the bank's form has that box: typed by default, masked, never sent to AI or the cloud voice, read back as "ending 1234", with an option to give it to staff instead.
- Close every port you start, and check none is left. Never touch 3000, 5173, 5174, 8080 or 8081.

**Git**
- Branch from an up-to-date `main`. Never merge: the owner merges.
- Commit as `Emmanuel <emmanueloyerinde881@gmail.com>`, with no Claude, AI or co-author lines in commits or pull requests.
- Give every PR a paste-ready title and description that fills `.github/pull_request_template.md`, ticking only what was really done.
- Before removing a worktree, look for uncommitted, unpushed and git-ignored files, and unlink any `node_modules` junctions: a forced delete can follow them into the real folder.

**Style**
- CSS: one property per line, never wrapped. Run `npm run format:css`.
- Plain words on every screen, in documents and in PRs.

## Checks

Node 22.13+ or 24+. CI (`.github/workflows/ci.yml`) runs the first five lines on every PR.

While working, run only the tests for the area you are changing (see the map in `docs/FORM_FIRST_APP.md`). Run the full suite and the builds once, at the end.

```bash
npm run format:css -- --check
npm run lint --workspace=@assisa/landing && npm run lint --workspace=@assisa/staff-app
npm test --workspace=@assisa/staff-app
npm run build:landing
npm run build:staff-app
npm run test:form-first && npm run build:form-first    # when apps/form-first changes
```

To try the staff app without spending anything (practice mode, bash):

```bash
cd apps/staff-app
VOICE_MOCK=1 OPENAI_API_KEY=disabled GEMINI_API_KEY=disabled npx vite --port 5178 --strictPort
```
