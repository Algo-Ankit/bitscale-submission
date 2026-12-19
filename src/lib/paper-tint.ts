import { mixHex } from "./sky";

/** The page's paper warms and cools with the time of day the plan is about. */
export const PAPER_TINTS = {
  morning: "#f8eedc",
  afternoon: "#f6efe6",
  evening: "#f3e4d6",
  night: "#0f1014",
} as const;

const DAY_STARTS = 5;
const NIGHT_STARTS = 19;

/** Day tints hold steady, then blend over the half hour either side of each change. Night is its own theme. */
const ANCHORS: [number, string][] = [
  [DAY_STARTS, PAPER_TINTS.morning],
  [10.5, PAPER_TINTS.morning],
  [11.5, PAPER_TINTS.afternoon],
  [15.5, PAPER_TINTS.afternoon],
  [16.5, PAPER_TINTS.evening],
  [NIGHT_STARTS, PAPER_TINTS.evening],
];

const wrap = (hour: number) => ((hour % 24) + 24) % 24;

export function isNightHour(hour: number): boolean {
  if (!Number.isFinite(hour)) return false;
  const h = wrap(hour);
  return h < DAY_STARTS || h >= NIGHT_STARTS;
}

export function paperTint(hour: number): string {
  if (!Number.isFinite(hour)) return PAPER_TINTS.afternoon;
  const h = wrap(hour);
  if (isNightHour(h)) return PAPER_TINTS.night;
  for (let i = 1; i < ANCHORS.length; i++) {
    const [to, toColor] = ANCHORS[i];
    if (h <= to) {
      const [from, fromColor] = ANCHORS[i - 1];
      return fromColor === toColor ? toColor : mixHex(fromColor, toColor, (h - from) / (to - from));
    }
  }
  return PAPER_TINTS.evening;
}

/** The paper for the light theme: night hours keep the evening paper until the night theme takes over. */
export function dayPaperTint(hour: number): string {
  return isNightHour(hour) ? PAPER_TINTS.evening : paperTint(hour);
}

/** A plan is a night plan when more than half of its time falls in night hours. */
export function planIsNight(window: { from: number; to: number } | undefined): boolean {
  if (!window || !Number.isFinite(window.from) || !Number.isFinite(window.to)) return false;
  const from = Math.round(window.from * 60);
  let to = Math.round(window.to * 60);
  if (to < from) to += 24 * 60;
  to = Math.min(to, from + 24 * 60);
  if (to === from) return isNightHour(window.from);
  let night = 0;
  for (let minute = from; minute < to; minute++) if (isNightHour(minute / 60)) night++;
  return night * 2 > to - from;
}
