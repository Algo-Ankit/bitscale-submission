/**
 * The Outplan mark: two stops joined by a short route, in ink on paper with a terracotta start.
 * `animated` draws the route in once, then the second stop lands.
 */
export function LogoMark({ className, animated = false }: { className?: string; animated?: boolean }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      <rect width="64" height="64" rx="16" style={{ fill: "var(--logo-tile, #1f1a17)" }} />
      <path
        d="M19 44C24 22 40 46 45 21"
        fill="none"
        stroke="#fff8f0"
        strokeOpacity="0.9"
        strokeWidth="4"
        strokeLinecap="round"
        pathLength={1}
        className={animated ? "logo-route" : undefined}
      />
      <circle cx="19" cy="44" r="6" fill="#e07a4f" />
      <circle cx="45" cy="21" r="6" fill="#fff8f0" className={animated ? "logo-pop" : undefined} />
    </svg>
  );
}
