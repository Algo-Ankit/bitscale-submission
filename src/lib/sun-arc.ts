const DAY = 24 * 60;

/** How far through the plan a clock time is, 0 at the first stop and 1 at the end. */
export function arcProgress(minutes: number, from: number, to: number): number {
  const span = (to - from + DAY) % DAY;
  if (span === 0) return 0;
  let into = (minutes - from + DAY) % DAY;
  // A time before the start (or long after the end) wraps to the far side; keep it at the nearer end.
  if (into > span) into = into - span > (DAY - span) / 2 ? 0 : span;
  return into / span;
}

/** A point on the arc in percent of the band: x across, y down. Parabola from 6% to 94% across, ends above the time labels. */
export function arcPoint(progress: number): { x: number; y: number } {
  const t = Math.min(1, Math.max(0, progress));
  return { x: 6 + 88 * t, y: 64 - 44 * 4 * t * (1 - t) };
}
