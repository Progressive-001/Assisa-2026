# Assisa: the film

"Say it, don't write it": Assisa's explainer film and its teaser, made in code with
[Remotion](https://www.remotion.dev). Each scene is a React component, and every frame is drawn from
the frame number, so a render is the same every time. No AI video is used, and rendering runs on
this computer.

The plan, the script and the shot list are kept privately in
`docs/private/plans/Explainer_Film_and_Hero_Plan.md`.

## The cuts
| Composition | Length | Size | For |
|---|---|---|---|
| `Explainer-16x9` | 60 s | 1920×1080 | the website ("Watch it work"), pitches |
| `Explainer-9x16` | 60 s | 1080×1920 | LinkedIn and other feeds, on a phone |
| `Teaser-16x9` | 15 s | 1920×1080 | the website's hero |
| `Teaser-1x1` | 15 s | 1080×1080 | social media |
| `Teaser-9x16` | 15 s | 1080×1920 | social media, on a phone |

## Two worlds
- **The real branch** is filmed: real hands, a real printed form, a real pen (`src/parts/Footage.tsx`).
  Put each clip in `public/footage/` and list it in `src/footage.ts`. Until a shot's clip is there,
  the film shows a card saying which shot goes in that place. Clips are not committed.
- **Assisa's world** is made here: the paper lifts off the counter into a dark stage and fills
  itself as she listens.
  - `src/parts/PaperSheet.tsx`: the 3D sheet (three.js), which ripples and turns.
  - `src/parts/formCanvas.ts`: the form drawn on it. Same layout, navy bars and blue-black ink as the
    app's paper form, with made-up details only.
  - `src/parts/Kiosk.tsx`: the kiosk tablet and the lime sound waves.
  - `src/parts/Screens.tsx`: the read-back card, the staff member's side, the ticket, the closing title.
  - `src/parts/Caption.tsx`: the words on screen (most people watch on mute).

Every beat's timing is in one place: `src/timeline.ts`.

## Working on it
From `apps/film`:

```bash
npm run studio                 # the live preview: http://localhost:3210 (play, scrub, pick a cut)
node scripts/stills.mjs Explainer-16x9 ../../docs/private/film/stills 15 440 990 1600
                               # storyboard stills: one PNG per frame number
npm run render -- Teaser-16x9 ../../docs/private/film/teaser-16x9.mp4
npm run typecheck
npm run lint
```

- **Ports:** the Studio uses 3210 and the renderer 3211 (`remotion.config.ts`), never 3000.
- **First render:** Remotion downloads its own headless browser (about 100 MB), once.
- **Where renders go:** `docs/private/film/` (git-ignored). Videos don't belong in git.
- **Size:** a 15-second 1080p cut is a few MB; the 60-second one, a few tens of MB.

## Rules
- Only claims the PRD allows: no invented customers, banks, numbers or results; no real bank's logo.
  Made-up details only (the customer is "Kehinde Ogundeyi", the bank is the demo's Sandbox Bank).
- Never the word "AI" on screen: say "Assisa".
- Nothing flashes faster than three times a second.
- Music must be licensed for commercial use; keep the track's licence page with the render.

## Licence
Remotion is free for individuals and for companies of up to three people; a larger company needs
Remotion's company licence. Assisa is one person today (November 2026).
