/** The ink route's easing (keep in step with .route-line in route-map.css). */
export const INK_EASE = "cubic-bezier(0.45, 0, 0.25, 1)";
const P1: [number, number] = [0.45, 0];
const P2: [number, number] = [0.25, 1];

function bezier(s: number, a: number, b: number): number {
  return 3 * (1 - s) ** 2 * s * a + 3 * (1 - s) * s ** 2 * b + s ** 3;
}

/** The moment (ms) the ink reaches a stop `fraction` of the way along the route. */
export function inkArrivalMs(fraction: number, startMs: number, drawMs: number): number {
  const f = Math.min(1, Math.max(0, fraction));
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2;
    if (bezier(mid, P1[1], P2[1]) < f) lo = mid;
    else hi = mid;
  }
  const time = bezier((lo + hi) / 2, P1[0], P2[0]);
  return Math.round(startMs + time * drawMs);
}

type LatLon = [number, number];

const step = (a: LatLon, b: LatLon) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** How far along the drawn path each stop sits, 0 to 1, by the path point nearest to it. */
export function routeFractions(path: LatLon[], stops: LatLon[]): number[] {
  const even = stops.map((_, i) => (stops.length > 1 ? i / (stops.length - 1) : 0));
  if (path.length < 2) return even;
  const along = [0];
  for (let i = 1; i < path.length; i++) along.push(along[i - 1] + step(path[i - 1], path[i]));
  const total = along.at(-1) ?? 0;
  if (total === 0) return even;
  // Stops are visited in order, so a stop never sits before the one before it (a looping path can't reorder them).
  let floor = 0;
  return stops.map((stop) => {
    let best = 0;
    for (let i = 1; i < path.length; i++) if (step(path[i], stop) < step(path[best], stop)) best = i;
    floor = Math.max(floor, Math.round((along[best] / total) * 1000) / 1000);
    return floor;
  });
}
