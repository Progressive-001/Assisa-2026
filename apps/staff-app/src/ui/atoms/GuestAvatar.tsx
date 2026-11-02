/** The guest's avatar: a grey, anonymous person (hair, shoulders, shirt collar), like the default
 *  user picture on a computer. It says "you're trying this as a guest". */
export default function GuestAvatar({ size = 40 }: { size?: number }) {
  return (
    <svg className="guest-avatar" width={size} height={size} viewBox="0 0 64 64" role="img" aria-label="Guest">
      <defs>
        <linearGradient id="ga-bg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#d9dce1" />
          <stop offset="1" stopColor="#b8bdc5" />
        </linearGradient>
        <clipPath id="ga-clip">
          <circle cx="32" cy="32" r="32" />
        </clipPath>
      </defs>
      <circle cx="32" cy="32" r="32" fill="url(#ga-bg)" />
      <g clipPath="url(#ga-clip)">
        {/* Shoulders and shirt */}
        <path d="M8 64c0-13.3 10.7-22 24-22s24 8.7 24 22Z" fill="#8a9099" />
        {/* Shirt collar */}
        <path d="M25.5 43.2 32 51l6.5-7.8c-2-.8-4.2-1.2-6.5-1.2s-4.5.4-6.5 1.2Z" fill="#eef0f3" />
        <path d="M32 51 29.6 47.6 32 45.2l2.4 2.4Z" fill="#6f757e" />
        {/* Neck */}
        <path d="M27.5 36h9v7.5c-1.4 1-2.9 1.5-4.5 1.5s-3.1-.5-4.5-1.5Z" fill="#a3a8b0" />
        {/* Head */}
        <ellipse cx="32" cy="26" rx="10.5" ry="12" fill="#a3a8b0" />
        {/* Hair */}
        <path d="M21.4 24.5c-.6-7.6 4.3-12.8 10.9-12.8 6.4 0 11 4.6 10.4 12.2-1.5-3.5-4.7-5.3-9-5.6-2.7-.2-5.2.5-7.1 2-1.9 1.4-3.6 2.9-5.2 4.2Z" fill="#6f757e" />
      </g>
    </svg>
  )
}
