// Renders the demo dashboard with a month of made-up activity, to look at the design without
// touching any stored counts: npx vite-node scripts/preview-dashboard.ts <out.html>
// Everything here is synthetic.

import { writeFileSync } from 'node:fs'
import { memoryCounters } from '../server/counters.ts'
import { demoStats, noteFeedback, noteStep } from '../server/demoStats.ts'
import type { Feedback } from '../server/feedback.ts'
import { memoryFeedbackStore } from '../server/feedbackStore.ts'
import { statsPage, viewOf } from '../server/statsPage.ts'

const out = process.argv[2] ?? 'dashboard-preview.html'
const now = Date.now()
const DAY = 86_400_000
const counters = memoryCounters(() => now)
const store = memoryFeedbackStore()

// A steady seeded random, so the preview looks the same each time.
let seed = 7
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646

const SITUATIONS = ['My transfer didn’t arrive', 'I was charged twice', 'The ATM didn’t give me cash', 'Money moved from my account', 'Their own situation']
const NOTES = [
  'It asked for my name twice, but the read-back was clear.',
  'Much faster than the paper form. My mother could use this.',
  'It did not hear me well in a noisy room.',
  'I liked that it read everything back before sending.',
  'The voice was a bit fast for me.',
  '',
  'Would love Yoruba and Hausa.',
  'Clear and simple. The reference number at the end is great.',
]
let demo = 0
for (let d = 27; d >= 0; d--) {
  const at = now - d * DAY - 2 * 3_600_000
  const people = Math.round(2 + rand() * 6 + (27 - d) * 0.25)
  for (let p = 0; p < people; p++) {
    const visitor = `10.0.${d}.${p}`
    const id = `preview-demo-${String(demo++).padStart(4, '0')}`
    await noteStep(counters, 'demo', id, 'hello', visitor, at)
    if (rand() < 0.82) await noteStep(counters, 'demo', id, 'explain', visitor, at)
    else continue
    if (rand() < 0.7) await noteStep(counters, 'demo', id, 'check', visitor, at)
    else continue
    const done = rand() < 0.8
    if (done) await noteStep(counters, 'demo', id, 'done', visitor, at)
    if (rand() < 0.45) {
      const r = rand()
      const worked = r < 0.55 ? 'yes' : r < 0.8 ? 'partly' : 'no'
      const h = rand()
      const f: Feedback = {
        worked,
        helps: h < 0.15 ? undefined : h < 0.75 ? 'yes' : h < 0.92 ? 'maybe' : 'no',
        who: rand() < 0.5 ? 'bank-staff' : rand() < 0.7 ? 'customer' : rand() < 0.5 ? 'other' : undefined,
        note: NOTES[Math.floor(rand() * NOTES.length)],
        email: rand() < 0.4 ? `tester${demo}@example.com` : '',
        demo: {
          ended: done ? 'finished' : rand() < 0.5 ? 'time' : 'messages',
          details: done ? 7 + Math.floor(rand() * 3) : 2 + Math.floor(rand() * 4),
          messages: 6 + Math.floor(rand() * 9),
          seconds: 90 + Math.floor(rand() * 210),
          situation: SITUATIONS[Math.floor(rand() * SITUATIONS.length)],
          device: rand() < 0.62 ? 'phone' : 'computer',
        },
      }
      await noteFeedback(counters, 'demo', f, at)
      await store.add('demo', f, at + p * 60_000)
    }
  }
}

const view = viewOf(new URLSearchParams(process.argv[3] ?? 'days=14'), 'demo', true)
const stats = await demoStats(counters, 'demo', now, view.days * 2)
writeFileSync(out, statsPage(stats, await store.list('demo', 2000, now), view, 'preview', now))
console.log(`wrote ${out}`)
