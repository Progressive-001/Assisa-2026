import { useId } from 'react'

/** The guest's avatar: a grey, anonymous person (side-swept hair, collared shirt), like a default
 *  profile picture. The head rises out of the top of the circle; the shoulders end at its edge.
 *  Also the customer's picture beside their messages in the chat. */
export default function GuestAvatar({ size = 40, label = 'Guest' }: { size?: number; label?: string }) {
  const id = useId()
  const bg = `${id}bg`
  const skin = `${id}skin`
  const shirt = `${id}shirt`
  const clip = `${id}clip`
  return (
    <svg className="guest-avatar" width={size} height={Math.round((size * 72) / 64)} viewBox="0 0 64 72" role="img" aria-label={label}>
      <defs>
        <linearGradient id={bg} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3a3f48" />
          <stop offset="1" stopColor="#23272e" />
        </linearGradient>
        <linearGradient id={skin} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#d3d6db" />
          <stop offset="1" stopColor="#a4a9b2" />
        </linearGradient>
        <linearGradient id={shirt} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#aeb3bb" />
          <stop offset="1" stopColor="#7c828c" />
        </linearGradient>
        {/* Below the circle's middle, the person is cut to the circle; above it, the head is free. */}
        <clipPath id={clip}>
          <circle cx="32" cy="42" r="28" />
          <rect x="0" y="0" width="64" height="42" />
        </clipPath>
      </defs>
      <circle cx="32" cy="42" r="28" fill={`url(#${bg})`} />
      <circle cx="32" cy="42" r="27.5" fill="none" stroke="#4b515b" />
      <g clipPath={`url(#${clip})`}>
        {/* Shoulders and shirt */}
        <path d="M1 72c1-12 8-18.5 18.5-21.5l7-2.6h11l7 2.6C55 53.5 62 60 63 72Z" fill={`url(#${shirt})`} />
        {/* Neck, with the shadow under the chin */}
        <path d="M26.8 33h10.4v13.6c-1.7 2-3.4 3-5.2 3s-3.5-1-5.2-3Z" fill="#9ea3ac" />
        <path d="M26.8 33h10.4v6.5c-1.7 1.4-3.4 2.1-5.2 2.1s-3.5-.7-5.2-2.1Z" fill="#8c929b" />
        {/* Collar */}
        <path d="M25.4 45.6 32 52.6l-3.6 4.6-7-8.8Z" fill="#c9ccd2" />
        <path d="M38.6 45.6 32 52.6l3.6 4.6 7-8.8Z" fill="#c9ccd2" />
        {/* Ears and head */}
        <ellipse cx="21.2" cy="26" rx="2.3" ry="3.6" fill="#b3b8bf" />
        <ellipse cx="42.8" cy="26" rx="2.3" ry="3.6" fill="#b3b8bf" />
        <path d="M21.4 23c0-8 4.8-12.6 10.6-12.6S42.6 15 42.6 23c0 9.4-5.1 16.6-10.6 16.6S21.4 32.4 21.4 23Z" fill={`url(#${skin})`} />
        {/* Hair, swept to one side */}
        <path d="M21.2 24.5c-1.8-10 2.6-18.6 11.6-19.1 4.9-.3 8.8 1.8 10.3 5.6 1.2 3.1.6 8-1 13-.7-4.6-2.2-7.8-4.8-9.6-3 1.7-7.9 2.6-12.2 2-2 1.6-3.3 4.4-3.9 8.1Z" fill="#555b67" />
      </g>
    </svg>
  )
}
