# Assisa: the films

"You talk. We take it down.": Assisa's films, made in code with [Remotion](https://www.remotion.dev).
Every frame is drawn from the frame number alone, so a render is the same every time, and rendering
runs on this computer.

There are four films and a logo animation. **"Say it"** (`src/film`) is drawn entirely in code. **"Not enough hands"**
**"Behind the glass"** and **"In the branch too"** (`src/hands`) are told with people: photographs and short clips of a
bank hall, with every word, name and screen drawn over them in code. Most of this page is about the
first; the people-led films have their own section below.

The plan and the script are kept privately in `docs/private/plans/Explainer_Film_and_Hero_Plan.md`.

## The cuts
One set of scenes makes every cut. A cut is a shape and a design.

| Composition | Size | What it is |
|---|---|---|
| `Film-16x9` | 1920×1080 | the film: the website, pitches, social media |
| `Film-9x16` | 1080×1920 | the film for a phone: the tablet above, the paper below |
| `Hands-16x9` | 1920×1080 | "Not enough hands", wide |
| `Hands-9x16` | 1080×1920 | "Not enough hands" for a phone: the picture as a band, the words below it |
| `Glass-16x9` | 1920×1080 | "Behind the glass", wide |
| `Glass-9x16` | 1080×1920 | "Behind the glass" for a phone |
| `Branch-16x9`, `Branch-9x16` | wide, tall | "In the branch too" |
| `Teaser-9x16`, `Teaser-16x9` | tall, wide | the teaser: 15 seconds for social media, cut from the people-led films |
| `Logo-16x9`, `Logo-1x1`, `Logo-9x16` | wide, square, tall | the logo animation (5.5 s): a voice becomes her mark (`src/Logo.tsx`) |

The length follows the voices (about 45 to 50 seconds). To add a cut, add a line to `src/Root.tsx`.

## The story
One customer's Monday morning, told twice by a narrator. The narrator's words are on screen too,
so the film tells its story without sound.

1. **9:12.** Kehinde sent money that never arrived.
2. **The bank.** She takes a number: A047, with 23 people ahead of her and two counters open.
3. **The form.** She isn't sure which box is which, and she has no pen. The pen writes in the wrong
   box and scratches it out; three screens of real hands say what people say at the counter.
4. **10:40.** Still waiting. The clock has run on; the board has barely moved.
5. **The question.** "What if she could just say it?" The clock winds back to 9:12.
6. **The same Monday, with Assisa.** She asks "Wetin happen?", Kehinde says it in her own words,
   and the form fills itself. "Is this correct?" "Yes."
7. **9:15.** Her complaint is with customer care: complete, confirmed, ready to review. She is not
   called back to any queue. She takes her ticket and goes on with her day.
8. **Later.** When the bank has looked into it, they reach her: a message on her phone.
9. **The close.** Assisa's mark, and "You talk / We take it down".

What the film does not say: that her problem is solved on the spot. Assisa takes the queue, the
form and the pen out of being heard, and hands the care team everything already collected.

## One line
One line never stops moving through the whole film, and does every job: it underlines the time,
counts the queue, is the pen that goes wrong (ink, on the paper), draws the screens, becomes a
voice, writes each answer, ticks the box, runs to customer care, draws the ticket, grows into the
phone, and at the end becomes the frame of Assisa's mark and comes home into it.

## The design (`src/film/look.ts`)
**Slate:** a soft graphite stage, neither black nor white, a little dim and heavy through the wait
and lifting as Assisa arrives; white paper; lime only as the accent. Three other designs made
along the way (night, day, pop) are still there to try: set `look` on a cut in `src/Root.tsx`.

## How it is built
Everything is in `src/film/`, and everything reads one clock.

| File | What it is |
|---|---|
| `clock.ts` | **The one clock, and the script.** The narrator's words; every moment, in seconds, for picture and sound; the list of sound cues. The whole film is laid out from the real length of the recorded lines (a line not yet recorded gets a fair guess from its number of words). |
| `layout.ts` | Where everything sits, for the wide film and the tall one. |
| `look.ts` | The designs. |
| `setup.ts` | What a cut is made with (layout, design, which stretches of the clock it plays). |
| `light.ts` | The line's engine: a list of jobs in time, an arc between jobs, easing and springs. |
| `journey.ts` | The line's whole path, job by job. |
| `LightLayer.tsx` | Draws the line: head, tail, what it leaves behind, the line that becomes a voice. |
| `paper.ts` | The 3D paper through the film: its pose, what is written on it, and where a point of the form lands on the stage (so the line stays glued to a sheet that is turning). |
| `Scenes.tsx` | The things the story is told with: the clock, the transfer, her number, the board, the queue, the phone. |
| `Stage.tsx` | The stage in each design, the camera (drift, push, shake), the grain. |
| `Glass.tsx` | The three screens of real footage. |
| `Tablet.tsx` | The kiosk tablet; its bars follow Assisa's real voice. |
| `Words.tsx` | Headlines, the chips holding what the customer says, and the narrator's captions. |
| `Desk.tsx`, `EndCard.tsx` | The care team's card and the ticket; the close. |
| `Mix.tsx` | Music, voices and sound effects, from the same clock. |

The paper itself is `src/parts/PaperSheet.tsx` (three.js) with the form drawn on it by
`src/parts/formCanvas.ts`: the same layout, navy bars and blue-black ink as the app's paper form.

## Sound
The voices come first, and the picture is timed to them.

```bash
node scripts/record-voice.mjs http://localhost:5195   # the narrator's eleven lines and Assisa's two, once (spends a little voice credit)
node scripts/voice-levels.mjs                          # measure them → src/film/voice.json: the film re-times itself
node scripts/make-sfx.mjs                              # make the sound effects → public/audio/sfx/
node scripts/beat.mjs public/audio/<track>.mp3         # a track's tempo, first beat and where it lifts
```

- **Voices:** `public/audio/voice-*.wav`. The narrator's words in `record-voice.mjs` must match
  `SCRIPT` in `clock.ts`. To record a line again, delete its file, record, and measure.
  Measuring also works out a gain for each line, so every line plays at the same level.
- **Music:** a quiet bed under the story. `MUSIC` in `clock.ts` names the track; the moment the
  whole band comes back is placed on Assisa's arrival, so the thin bars before it fall under
  "Still waiting" and the question. How loud it is against the voices is `MUSIC_LEVEL` in `Mix.tsx`.
- **Sound effects:** soft, one for each visible move (`CUES` in `clock.ts`). Most are made by
  `make-sfx.mjs`; pen and paper use real recordings when they are in `public/audio/sfx/`.
- Audio files are not committed. A file that isn't there is left out, so the film always renders.

## The people-led films (`src/hands`)
One component (`src/PeopleFilm.tsx`) plays either film. Each film is a **story**: its script, its
pictures in order, and when everything drawn over them happens. A new film is a new story, not new code.

- **"Not enough hands"** (`hands.ts`). A full bank hall on a Monday: forty people, every desk busy,
  and nobody at fault. Three customers are each losing something by waiting (a closed shop, small
  print he can't read, a thirty-minute break), and the officer behind the glass has one pair of
  hands. Then each of them says what happened, to Assisa, and her team receives every complaint complete.
- **"Behind the glass"** (`glass.ts`). The same Monday from the staff's side. Amaka's morning goes
  on forms, not on complaints: "She is not slow. She is one person." Then Assisa listens first, and
  what reaches her is typed, complete and confirmed. This is the one to show a bank.

- **"In the branch too"** (`branch.ts`). Banks already answer customers on the phone, and the film
  says so first. Then: some things still bring you to the branch, and there Assisa listens too.
  "Your app. Your staff. And now, Assisa." It names no bank and no bank's assistant, and on a map of
  Nigeria it shows only the live languages as live (English, Pidgin) and the rest as coming.

In all of them, the hall is still busy at the end, the staff are never blamed, and Assisa never replaces them.

| File | What it is |
|---|---|
| `story.ts` | What a story is made of, and the helpers every story uses (timing from the recorded lines). |
| `hands.ts`, `glass.ts`, `branch.ts`, `teaser.ts` | The stories. The teaser reuses lines already recorded, so it needs no new recording. `stories.ts` lists them by name. |
| `shots.ts` | The pictures: files, sizes, usual camera moves, and the corners of the tablet in the two pictures that show it. |
| `Picture.tsx` | The picture layer: stills and clips, crossfades, wide and tall crops. |
| `Screen.tsx` | Assisa's own screen, fitted onto the tablet in a picture; the line of a voice. |
| `Scenes.tsx` | Everything drawn over the pictures: the clock, name tags, speech bubbles, headlines, the form popping out beside Assisa's screen and filling, the care team's card, the phone message, the close, the captions. |
| `FormTroubles.tsx` | "Behind the glass" only: the unreadable name and the account number one digit short. |
| `BranchScenes.tsx`, `nigeria.ts` | "In the branch too" only: the bank's chat on a phone, the map of Nigeria as dots (a hand-drawn border of about seventy points), and the three closing cards. |
| `Mix.tsx` | Music, voices and a few soft sounds. The clips' own sound is not used. |

- **Pictures:** `public/pictures` (out of git; see the README there). They are made pictures of
  people, used as scenes: never present anyone in them as a real customer or member of staff.
- **No words in a picture.** Every name, sign, bubble and screen is drawn in code, so it is sharp
  and can be changed. A picture's tablet, laptop or phone screen must be blank.
- **A clip with the tablet in it needs a still camera,** so the screen placed on it stays put.
- **Voices:** the narrator's lines are `voice-h1` to `voice-h14`, `voice-g1` to `voice-g10` and `voice-p1` to `voice-p7` in
  `record-voice.mjs`; Assisa's two lines are shared with the first film, and "Behind the glass"
  reuses `voice-h7` and `voice-h14`.

## Footage
`src/footage.ts` says which clip each screen plays. Today they are free stock clips (Mixkit Stock
Video Free License: commercial use, no credit needed; pages listed in
`public/footage/LICENCES.txt`). Clips marked "Restricted" on Mixkit must not be used. Emmanuel's own
footage replaces them: put the clip in `public/footage/` and change the file name in `footage.ts`.

## Working on it
From `apps/film`:

```bash
npm run studio                                   # live preview: http://localhost:3210
STILL_SCALE=0.5 node scripts/stills.mjs ../../docs/private/film/stills Film-16x9 30 255 600 -- Film-9x16 30 255
                                                 # stills of chosen frames (look before a long render)
npm run render -- Film-16x9 ../../docs/private/film/film-16x9-raw.mp4
node scripts/master.mjs ../../docs/private/film/film-16x9-raw.mp4 ../../docs/private/film/film-16x9.mp4
                                                 # sound to -14 LUFS; the picture is copied untouched
npm run typecheck
npm run lint
```

- **Look at stills first.** A still takes seconds; a full render takes many minutes.
- **Ports:** the Studio uses 3210 and the renderer 3211 (`remotion.config.ts`), never 3000.
- **Where renders go:** `docs/private/film/` (git-ignored). Videos don't belong in git.
- **Temporary files:** each render leaves a `remotion-webpack-bundle-…` folder of about 440 MB in
  the computer's Temp folder. Delete them after a batch of renders.

## Rules
- Only claims the PRD allows: no invented customers, banks, numbers or results; no real bank's logo.
  Made-up details only (the customer is "Kehinde Ogundeyi", the bank is the demo's Sandbox Bank).
- Never promise that a problem is solved on the spot, or how fast the bank will answer.
- Never the word "AI" on screen: say "Assisa".
- Headlines carry no full stop. What Assisa, the customer and the narrator say is written as said.
- Nothing flashes faster than three times a second.
- Music, footage and recorded sounds must be licensed for commercial use; keep each licence page
  listed beside the files.

## Licence
Remotion is free for individuals and for companies of up to three people; a larger company needs
Remotion's company licence. Assisa is one person today (November 2026).
