import { useId } from "react";

const WEEKDAYS: [number, number][] = [
  [12.9, 39],
  [17.9, 34.2],
  [24.5, 31.1],
  [32, 30],
  [39.5, 31.1],
];
const SATURDAY: [number, number] = [46.1, 34.2];
const SUNDAY: [number, number] = [54, 42.5];

export function LogoMark({ className, animated = false }: { className?: string; animated?: boolean }) {
  const id = useId();
  const pop = (order: number) =>
    animated ? { className: "logo-pop", style: { animationDelay: `${order * 80}ms` } } : {};

  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      <defs>
        <linearGradient id={`${id}-tile`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff6ea" />
          <stop offset="1" stopColor="#ffdccb" />
        </linearGradient>
        <radialGradient id={`${id}-sun`} cx="0.4" cy="0.35">
          <stop offset="0" stopColor="#ffe9a0" />
          <stop offset="0.6" stopColor="#ffb347" />
          <stop offset="1" stopColor="#ff7a59" />
        </radialGradient>
        <linearGradient id={`${id}-gloss`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.32" />
          <stop offset="0.45" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill={`url(#${id}-tile)`} />
      {[...WEEKDAYS, SUNDAY].map(([cx, cy], i) => (
        <circle key={cx} cx={cx} cy={cy} r="2.4" fill="#a99ccf" {...pop(i === WEEKDAYS.length ? 8 : i)} />
      ))}
      <circle
        cx={SATURDAY[0]}
        cy={SATURDAY[1]}
        r="9.5"
        fill="#ffb347"
        opacity="0.3"
        className={animated ? "logo-halo" : undefined}
      />
      <circle cx={SATURDAY[0]} cy={SATURDAY[1]} r="6.5" fill={`url(#${id}-sun)`} {...pop(6)} />
      <rect x="10" y="47" width="44" height="2.4" rx="1.2" fill="#2b2457" opacity="0.85" />
      <rect width="64" height="64" rx="16" fill={`url(#${id}-gloss)`} />
    </svg>
  );
}
