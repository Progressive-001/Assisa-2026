/**
 * The hero illustration: a bank branch. A customer stands and talks to an iPad; across the desk a
 * staff member works on a laptop where Assisa fills in the bank's form. A line of light carries the
 * customer's words (₦12,500, Monday, mobile app) from the iPad into the form. Synthetic example.
 * Everything moves gently and loops; with reduced motion it is a still, finished scene.
 */
export default function BranchScene() {
  return (
    <figure className="scene" aria-label="Illustration: a customer talks to an iPad while a staff member, at a laptop, watches Assisa fill in the bank's form">
      <svg className="scene-art" viewBox="0 0 640 540" role="img" aria-hidden="true">
        <defs>
          <linearGradient id="sc-wall" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" className="sc-wall-a" />
            <stop offset="1" className="sc-wall-b" />
          </linearGradient>
          <linearGradient id="sc-sky" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#fff6c7" />
            <stop offset="1" stopColor="#cdeef2" />
          </linearGradient>
          <linearGradient id="sc-wood" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#c48a5a" />
            <stop offset="1" stopColor="#9c6a42" />
          </linearGradient>
          <linearGradient id="sc-screen" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset="1" stopColor="#f2f4f7" />
          </linearGradient>
          <linearGradient id="sc-beam" x1="1" y1="0" x2="0" y2="0">
            <stop offset="0" stopColor="#e4f222" stopOpacity="0" />
            <stop offset=".5" stopColor="#e4f222" />
            <stop offset="1" stopColor="#e4f222" stopOpacity="0" />
          </linearGradient>
          <clipPath id="sc-room"><rect x="16" y="28" width="608" height="496" rx="40" /></clipPath>
        </defs>

        <g clipPath="url(#sc-room)">
          {/* The room: wall, window with soft daylight, floor */}
          <rect x="16" y="28" width="608" height="496" fill="url(#sc-wall)" />
          <g className="sc-window">
            <rect x="70" y="78" width="200" height="150" rx="14" fill="url(#sc-sky)" />
            <path d="M170 78v150M70 153h200" className="sc-mullion" />
            <rect x="70" y="78" width="200" height="150" rx="14" className="sc-frame" />
          </g>
          <rect x="16" y="452" width="608" height="80" className="sc-floor" />
          <ellipse cx="190" cy="470" rx="170" ry="12" className="sc-shadow" />
          <ellipse cx="478" cy="472" rx="70" ry="9" className="sc-shadow" />

          {/* A plant in the corner */}
          <g>
            <path d="M574 330c-22-30-26-62-10-86 6 30 18 52 30 70Z" fill="#3f8a5a" />
            <path d="M584 330c4-36 22-64 42-74-6 32-18 58-34 78Z" fill="#2f7349" />
            <path d="M570 334c-30-14-48-36-50-60 22 14 40 32 54 52Z" fill="#4c9c68" />
            <path d="M556 330h50l-8 52h-34Z" fill="#d07a4a" />
            <path d="M556 330h50v8h-50Z" fill="#b8653a" />
          </g>

          {/* ── Staff member, seated behind the desk ── */}
          <g className="sc-staff">
            {/* chair back */}
            <rect x="104" y="250" width="110" height="120" rx="22" fill="#2f3a4a" />
            {/* torso: blazer over a teal shirt, with a lanyard */}
            <path d="M120 360c0-58 22-96 50-100h8c28 4 50 42 50 100Z" fill="#33475f" />
            <path d="M160 262l14 30 14-30Z" fill="#2fa6b4" />
            <path d="M166 262l8 64 8-64" fill="none" stroke="#e4f222" strokeWidth="3" />
            <rect x="166" y="322" width="16" height="20" rx="3" fill="#e4f222" />
            {/* neck and head */}
            <path d="M166 232h16v30h-16Z" fill="#8a5a3c" />
            <ellipse cx="174" cy="208" rx="27" ry="31" fill="#9a663f" />
            <ellipse cx="149" cy="212" rx="5" ry="8" fill="#8a5a3c" />
            {/* short hair */}
            <path d="M147 205c-3-26 12-42 30-42 18 0 30 14 26 36-4-12-14-20-28-20-12 0-22 8-28 26Z" fill="#1d1a19" />
            {/* face turned to the laptop: a hint of brow and a calm smile */}
            <path d="M186 205h8M187 222q5 4 10 0" fill="none" stroke="#5b3a24" strokeWidth="2.4" strokeLinecap="round" />
            {/* arms reaching to the keyboard */}
            <path d="M138 290c-6 26 4 44 34 50l40 2" fill="none" stroke="#33475f" strokeWidth="20" strokeLinecap="round" />
            <path d="M206 286c16 18 30 34 52 42" fill="none" stroke="#2c3e54" strokeWidth="20" strokeLinecap="round" />
            <circle cx="214" cy="342" r="9" fill="#9a663f" />
            <circle cx="260" cy="330" r="9" fill="#9a663f" />
          </g>

          {/* ── Desk with the laptop ── */}
          <rect x="54" y="340" width="300" height="16" rx="7" fill="url(#sc-wood)" />
          <rect x="66" y="356" width="276" height="100" rx="6" fill="#8a5c38" />
          <rect x="80" y="370" width="110" height="34" rx="6" fill="#9c6a42" />
          <circle cx="135" cy="387" r="3" fill="#6f482b" />

          <g className="sc-laptop">
            {/* screen, angled towards us */}
            <path d="M232 222l118-8 6 118-118 6Z" fill="#1c2128" />
            <path d="M238 228l106-7 5 106-106 5Z" fill="url(#sc-screen)" />
            {/* Assisa's form on the screen: labels, values filling in, a confirm bar */}
            <g className="sc-form">
              <rect x="246" y="236" width="40" height="5" rx="2.5" fill="#1c2128" opacity=".75" transform="rotate(-4 246 236)" />
              {[0, 1, 2, 3].map((i) => (
                <g key={i} transform={`rotate(-4 250 ${256 + i * 18})`}>
                  <rect x="248" y={252 + i * 18} width="22" height="4" rx="2" fill="#9aa3ad" />
                  <rect x="276" y={250 + i * 18} width="58" height="8" rx="3" fill="#eef0f3" />
                  <rect className={`sc-fill sc-fill-${i}`} x="276" y={250 + i * 18} width="58" height="8" rx="3" fill="#e4f222" />
                </g>
              ))}
              <g transform="rotate(-4 260 326)" className="sc-confirm">
                <rect x="250" y="320" width="86" height="11" rx="5.5" fill="#e4f222" />
                <path d="M286 325.5l3 3 6-6" fill="none" stroke="#1c2128" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              </g>
            </g>
            {/* base and keyboard */}
            <path d="M216 338l146-8 10 12-152 8Z" fill="#c3c8cf" />
            <path d="M226 341l128-7" stroke="#9aa1aa" strokeWidth="2" />
          </g>

          {/* ── Customer, standing, talking to an iPad ── */}
          <g className="sc-customer">
            {/* legs and shoes */}
            <path d="M462 376l-6 86M492 376l6 86" fill="none" stroke="#2b3550" strokeWidth="18" strokeLinecap="round" />
            <path d="M444 464h22v8h-26Z M490 464h22l4 8h-26Z" fill="#1d1a19" />
            {/* a warm amber top with a patterned hem */}
            <path d="M436 384c-4-74 8-128 40-136h6c32 8 44 62 40 136Z" fill="#e8963a" />
            <path d="M436 372h86v12h-86Z" fill="#c4702a" />
            <path d="M444 372l6 12 6-12 6 12 6-12 6 12 6-12 6 12 6-12 6 12 6-12 6 12 6-12" fill="none" stroke="#f7c06b" strokeWidth="2" />
            {/* neck, head, headwrap */}
            <path d="M470 222h18v28h-18Z" fill="#6b4126" />
            <ellipse cx="478" cy="196" rx="27" ry="31" fill="#7a4b2c" />
            <path d="M448 186c-4-30 14-50 34-50 22 0 36 18 30 46-6-14-20-22-34-22-14 0-24 10-30 26Z" fill="#1f8a96" />
            <path d="M452 160c10-22 40-30 58-12 4 4 2 10-4 8-16-8-36-6-50 8-4 2-6-2-4-4Z" fill="#26a3b0" />
            <path d="M506 150c14-6 24 0 22 10-6-4-14-4-20 0Z" fill="#1f8a96" />
            {/* face turned to the iPad: brow, open mouth (speaking) */}
            <path d="M458 194h8" fill="none" stroke="#4a2c18" strokeWidth="2.4" strokeLinecap="round" />
            <ellipse cx="461" cy="212" rx="4" ry="3" fill="#4a2c18" />
            {/* arms holding the iPad up in front */}
            <path d="M456 268C440 290 422 312 406 330" fill="none" stroke="#c4702a" strokeWidth="17" strokeLinecap="round" />
            <path d="M506 270C514 296 494 314 458 306" fill="none" stroke="#d47f30" strokeWidth="17" strokeLinecap="round" />
            {/* the iPad, with Assisa listening */}
            <g transform="rotate(-8 418 290)">
              <rect x="386" y="252" width="66" height="88" rx="9" fill="#1c2128" />
              <rect x="391" y="257" width="56" height="78" rx="5" fill="#0f1215" />
              <circle cx="419" cy="273" r="9" fill="none" stroke="#e4f222" strokeWidth="1.6" />
              <rect x="416.5" y="268" width="5" height="8" rx="2.5" fill="#e4f222" />
              <g className="sc-wave">
                {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
                  <rect key={i} x={397 + i * 5.2} y="300" width="3" height="14" rx="1.5" fill={i % 3 === 0 ? '#02b8cc' : '#e4f222'} style={{ animationDelay: `${i * -90}ms` }} />
                ))}
              </g>
              <rect x="398" y="322" width="42" height="4" rx="2" fill="#3a4049" />
            </g>
            <circle cx="406" cy="331" r="8.5" fill="#7a4b2c" />
            <circle cx="456" cy="305" r="8.5" fill="#7a4b2c" />
          </g>

          {/* Speech: soft arcs from the customer to the iPad */}
          <g className="sc-speech" fill="none" stroke="#e4f222" strokeWidth="2.4" strokeLinecap="round">
            <path d="M444 210q-6 10 0 20" />
            <path d="M434 204q-10 16 0 32" />
            <path d="M424 198q-14 22 0 44" />
          </g>

          {/* The customer's words travel from the iPad into the form */}
          <path className="sc-beam-path" d="M388 300C360 300 372 268 350 262" fill="none" stroke="url(#sc-beam)" strokeWidth="2.5" strokeDasharray="2 7" strokeLinecap="round" />
        </g>
      </svg>

      {/* Floating notes: real text, so it stays sharp and follows the theme */}
      <div className="scene-note scene-said">
        <span className="sn-k"><i />Customer said</span>
        “I sent <mark>₦12,500</mark> to my sister on <mark>Monday</mark>, in the <mark>mobile app</mark>…”
      </div>
      <div className="scene-note scene-form">
        <span className="sn-k"><i />Assisa · bank’s form</span>
        <b>5 of 5 details filled</b>
        <span className="sn-sub">Read back to the customer to confirm</span>
      </div>
      <div className="scene-chips" aria-hidden="true">
        <span className="sc-chip c1">₦12,500</span>
        <span className="sc-chip c2">Monday</span>
        <span className="sc-chip c3">Mobile app</span>
      </div>
      <figcaption className="scene-cap">Illustration · synthetic example</figcaption>
    </figure>
  )
}
