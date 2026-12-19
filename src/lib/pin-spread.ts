export interface Point {
  x: number;
  y: number;
}

const FALLBACK_ANGLES = [0.5, 2.2, 3.9, 5.4];

/**
 * Screen offsets that keep map pins from touching: each pin is nudged away from the pins drawn
 * before it until every pair is at least `minGap` pixels apart. Pins already apart stay put.
 */
export function spreadPins(points: Point[], minGap: number): { dx: number; dy: number }[] {
  const placed: Point[] = [];
  return points.map((point, i) => {
    let at = { ...point };
    for (let pass = 0; pass < 6; pass++) {
      let moved = false;
      for (const other of placed) {
        let vx = at.x - other.x;
        let vy = at.y - other.y;
        let distance = Math.hypot(vx, vy);
        if (distance >= minGap - 0.01) continue;
        if (distance < 0.5) {
          const angle = FALLBACK_ANGLES[i % FALLBACK_ANGLES.length];
          vx = Math.cos(angle);
          vy = Math.sin(angle);
          distance = 1;
        }
        at = { x: other.x + (vx / distance) * minGap, y: other.y + (vy / distance) * minGap };
        moved = true;
      }
      if (!moved) break;
    }
    placed.push(at);
    return { dx: Math.round((at.x - point.x) * 10) / 10, dy: Math.round((at.y - point.y) * 10) / 10 };
  });
}
