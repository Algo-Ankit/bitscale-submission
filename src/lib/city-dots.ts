/** Candidate places as ink dots on a small paper map while the planner works ("city wakes up"). */

export interface CityDot {
  x: number;
  y: number;
  cluster: number;
  chosen: boolean;
}

export const CLUSTERS: { x: number; y: number }[] = [
  { x: 62, y: 48 },
  { x: 150, y: 86 },
  { x: 236, y: 44 },
  { x: 268, y: 104 },
];

/** A small seeded generator so the server and the browser draw the same dots. */
function random(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

export function cityDots(count = 34, seed = 7): CityDot[] {
  const next = random(seed);
  return Array.from({ length: count }, (_, i) => ({
    x: 12 + next() * 296,
    y: 14 + next() * 112,
    cluster: i % CLUSTERS.length,
    // The first dot of three clusters ends up "chosen": a plan has a few stops.
    chosen: i < 3,
  }));
}

/** Where a dot sits at a point of the planning run: scattered, then drawn toward its cluster. */
export function dotPosition(dot: CityDot, progress: number): { x: number; y: number } {
  const pull = Math.min(1, Math.max(0, (progress - 0.25) / 0.45)) * (dot.chosen ? 0.92 : 0.7);
  const target = CLUSTERS[dot.cluster];
  return { x: dot.x + (target.x - dot.x) * pull, y: dot.y + (target.y - dot.y) * pull };
}

/** How many dots are on the map yet: they fade on one by one through the first part of the run. */
export function dotsShown(count: number, progress: number): number {
  return Math.max(4, Math.min(count, Math.round(count * Math.min(1, progress / 0.3 + 0.12))));
}
