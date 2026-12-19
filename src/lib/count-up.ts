/**
 * The number a count-up shows `elapsed` ms into its run: eased out, and always between 0 and `to`.
 * A frame's timestamp can be earlier than the moment the run started, so progress is clamped.
 */
export function countUpValue(to: number, elapsed: number, duration: number): number {
  const t = duration <= 0 ? 1 : Math.min(1, Math.max(0, elapsed / duration));
  return Math.round(to * (1 - (1 - t) ** 3));
}
