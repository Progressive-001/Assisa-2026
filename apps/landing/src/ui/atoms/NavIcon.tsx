// Line icons for the menu panels. 24px grid, drawn with the current text colour.
const PATHS = {
  // What was said, written down: a speech bubble holding the lines of a form.
  agent: ['M4 4h16v12H10l-4 4v-4H4z', 'M8 8.5h8', 'M8 11.5h5'],
  console: ['M3 5h18v12H3z', 'M8 21h8', 'M12 17v4', 'M7 9h6', 'M7 12h4'],
  check: ['M5 4h14v16H5z', 'M8.5 12l2.5 2.5L16 9.5'],
  wave: ['M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3z', 'M6 11a6 6 0 0 0 12 0', 'M12 17v4'],
  chart: ['M4 20V10', 'M10 20V4', 'M16 20v-7', 'M22 20H2'],
  plug: ['M9 3v5', 'M15 3v5', 'M6 8h12v3a6 6 0 0 1-12 0z', 'M12 17v4'],
  bank: ['M3 10l9-6 9 6', 'M5 10v8', 'M10 10v8', 'M14 10v8', 'M19 10v8', 'M3 21h18'],
  umbrella: ['M3 12a9 9 0 0 1 18 0z', 'M12 12v6a2 2 0 0 0 4 0'],
  health: ['M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z', 'M9 11h6', 'M12 8v6'],
  phone: ['M7 2h10v20H7z', 'M11 18h2'],
  gov: ['M12 3l9 5H3z', 'M5 8v10', 'M19 8v10', 'M9.5 8v10', 'M14.5 8v10', 'M3 21h18'],
  bolt: ['M13 2L4 14h7l-1 8 9-12h-7z'],
  school: ['M2 9l10-5 10 5-10 5z', 'M6 11v5c3 2 9 2 12 0v-5', 'M22 9v6'],
  shield: ['M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z', 'M9 12l2 2 4-4'],
  question: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', 'M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.7', 'M12 17h.01'],
  map: ['M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z', 'M9 3v15', 'M15 6v15'],
  flag: ['M5 21V4', 'M5 4h11l-2 4 2 4H5'],
  mail: ['M3 5h18v14H3z', 'M3 6l9 7 9-7'],
  steps: ['M4 6h4', 'M4 12h8', 'M4 18h12', 'M20 6l-3 3'],
} as const

export type NavIconName = keyof typeof PATHS

export default function NavIcon({ name }: { name: NavIconName }) {
  return (
    <svg className="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {PATHS[name].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  )
}
