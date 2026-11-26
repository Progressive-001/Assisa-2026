// "Watch it fill the form": the real /try demo, playing on the landing page.
//
// This section used to draw its own copy of the walkthrough — its own kiosk chrome, its own scripted
// copy, its own staff screen. It doesn't any more. KioskStage mounts the staff app's own kiosk screen
// (its welcome, its conversation, its live bank form, its staff side, its end) inside the stage and
// drives it with a real cursor, so what plays here is exactly what /try plays: the same screens, the
// same words, the same components, in both languages.
//
// Nothing about the demo lives here. This file is the section's mount, and nothing else. It is also
// where the demo's code is cut off from the rest of the page: DemoSection fetches this file (and with
// it the whole kiosk and its stylesheet) only when the visitor scrolls near the section.

import KioskStage, { type FirstFit } from './KioskStage'

export default function HeroScene({ first }: { first?: FirstFit }) {
  return <KioskStage first={first} />
}
