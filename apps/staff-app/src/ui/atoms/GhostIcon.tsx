/** A friendly ghost: the sign of guest mode ("you're trying Assisa as a guest"). */
export default function GhostIcon({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M12 2.5c-4.4 0-7.5 3.3-7.5 7.6v10.2c0 .9 1 1.4 1.7.8l1.4-1.2 1.6 1.4c.4.3.9.3 1.3 0l1.5-1.4 1.5 1.4c.4.3.9.3 1.3 0l1.6-1.4 1.4 1.2c.7.6 1.7.1 1.7-.8V10.1c0-4.3-3.1-7.6-7.5-7.6Z"
        fill="currentColor"
      />
      <circle cx="9.3" cy="10.4" r="1.4" fill="var(--color-void, #0b0c0e)" />
      <circle cx="14.7" cy="10.4" r="1.4" fill="var(--color-void, #0b0c0e)" />
    </svg>
  )
}
