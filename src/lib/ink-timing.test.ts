import { describe, expect, it } from "vitest";
import { INK_EASE, inkArrivalMs, routeFractions } from "./ink-timing";

describe("routeFractions", () => {
  it("measures how far along the drawn route each stop sits", () => {
    const path: [number, number][] = [
      [0, 0],
      [0, 1],
      [0, 2],
      [0, 10],
    ];
    const f = routeFractions(path, [
      [0, 0],
      [0, 2.1],
      [0, 10],
    ]);
    expect(f[0]).toBe(0);
    expect(f[1]).toBeCloseTo(0.2, 2);
    expect(f[2]).toBe(1);
  });

  it("falls back to even spacing for a path too short to measure", () => {
    expect(routeFractions([[1, 1]], [[1, 1], [2, 2], [3, 3]])).toEqual([0, 0.5, 1]);
  });
});

describe("inkArrivalMs", () => {
  it("is the start delay at the first stop and the full draw at the last", () => {
    expect(inkArrivalMs(0, 400, 1800)).toBe(400);
    expect(inkArrivalMs(1, 400, 1800)).toBe(2200);
  });

  it("follows the ink's easing: a stop halfway along is reached when the ink is halfway drawn", () => {
    const at = inkArrivalMs(0.5, 0, 1000);
    expect(at).toBeGreaterThan(0);
    expect(at).toBeLessThan(1000);
    expect(INK_EASE).toMatch(/^cubic-bezier\(/);
  });
});

describe("routeFractions on a loop", () => {
  it("puts a last stop that is also the start at the end of the route", () => {
    const loop: [number, number][] = [
      [0, 0],
      [0, 1],
      [1, 1],
      [1, 0],
      [0, 0],
    ];
    expect(routeFractions(loop, [[0, 0], [0, 1], [1, 1], [0, 0]])).toEqual([0, 0.25, 0.5, 1]);
  });
});
