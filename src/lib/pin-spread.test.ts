import { describe, expect, it } from "vitest";
import { spreadPins } from "./pin-spread";

const gap = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

describe("spreadPins", () => {
  it("leaves pins that are already apart where they are", () => {
    expect(spreadPins([{ x: 0, y: 0 }, { x: 100, y: 0 }], 34)).toEqual([{ dx: 0, dy: 0 }, { dx: 0, dy: 0 }]);
  });

  it("moves a later pin off an earlier one so they never touch", () => {
    const points = [{ x: 100, y: 100 }, { x: 110, y: 104 }];
    const offsets = spreadPins(points, 34);
    const moved = points.map((p, i) => ({ x: p.x + offsets[i].dx, y: p.y + offsets[i].dy }));
    expect(offsets[0]).toEqual({ dx: 0, dy: 0 });
    expect(gap(moved[0], moved[1])).toBeGreaterThanOrEqual(33.9);
  });

  it("separates pins at exactly the same spot and keeps three crowded pins apart", () => {
    const points = [{ x: 50, y: 50 }, { x: 50, y: 50 }, { x: 52, y: 51 }];
    const offsets = spreadPins(points, 34);
    const moved = points.map((p, i) => ({ x: p.x + offsets[i].dx, y: p.y + offsets[i].dy }));
    for (let i = 0; i < moved.length; i++) {
      for (let j = i + 1; j < moved.length; j++) expect(gap(moved[i], moved[j])).toBeGreaterThanOrEqual(33.9);
    }
  });
});
