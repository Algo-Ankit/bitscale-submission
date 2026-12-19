import { cityDots, dotPosition, dotsShown } from "@/lib/city-dots";

const DOTS = cityDots();
const STREETS = [
  "M0 70 C60 62 110 78 170 70 S270 58 320 66",
  "M96 0 C102 40 88 90 104 140",
  "M206 0 C196 50 214 92 200 140",
  "M0 118 C80 104 180 124 320 108",
  "M20 22 C90 30 150 16 240 26 S300 20 320 30",
];

/**
 * While the planner works, the city wakes up: candidate places fade onto a paper map as ink dots,
 * drift into neighbourhoods, and the few that make the plan glow terracotta near the end.
 */
export function CityWakes({ progress }: { progress: number }) {
  const shown = dotsShown(DOTS.length, progress);
  const choosing = progress >= 0.7;
  return (
    <svg viewBox="0 0 320 140" className="city-wakes block h-auto w-full" aria-hidden>
      <rect width="320" height="140" className="fill-paper-2" />
      <path d="M232 92c14-10 34-8 40 4s-6 26-24 24-28-18-16-28z" className="fill-[var(--water)] opacity-70" />
      <path d="M30 86c18-8 40-2 44 12s-14 22-32 18-24-22-12-30z" className="fill-[var(--park)]" />
      {STREETS.map((d) => (
        <path key={d} d={d} className="city-street" />
      ))}
      {DOTS.slice(0, shown).map((dot, i) => {
        const { x, y } = dotPosition(dot, progress);
        const state = choosing ? (dot.chosen ? "chosen" : "faded") : "live";
        return (
          <circle
            key={i}
            r={dot.chosen && choosing ? 5 : 2.6}
            className="city-dot"
            data-state={state}
            style={{ transform: `translate(${x}px, ${y}px)`, animationDelay: `${i * 70}ms` }}
          />
        );
      })}
    </svg>
  );
}
