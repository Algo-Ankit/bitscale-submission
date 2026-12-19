import { describe, expect, it } from "vitest";
import { CLUSTERS, cityDots, dotPosition, dotsShown } from "./city-dots";

describe("cityDots", () => {
  it("draws the same dots every time, inside the map", () => {
    const a = cityDots();
    expect(a).toEqual(cityDots());
    expect(a).toHaveLength(34);
    for (const dot of a) {
      expect(dot.x).toBeGreaterThanOrEqual(0);
      expect(dot.x).toBeLessThanOrEqual(320);
      expect(dot.y).toBeGreaterThanOrEqual(0);
      expect(dot.y).toBeLessThanOrEqual(140);
    }
    expect(a.filter((dot) => dot.chosen)).toHaveLength(3);
  });
});

describe("dotPosition", () => {
  it("starts scattered and is drawn toward its cluster as planning goes on", () => {
    const [dot] = cityDots();
    const target = CLUSTERS[dot.cluster];
    const distance = (p: { x: number; y: number }) => Math.hypot(p.x - target.x, p.y - target.y);
    expect(dotPosition(dot, 0)).toEqual({ x: dot.x, y: dot.y });
    expect(distance(dotPosition(dot, 0.5))).toBeLessThan(distance(dotPosition(dot, 0)));
    expect(distance(dotPosition(dot, 1))).toBeLessThan(distance(dotPosition(dot, 0.5)));
  });
});

describe("dotsShown", () => {
  it("shows a few dots at once and all of them by a third of the way", () => {
    expect(dotsShown(34, 0)).toBeGreaterThanOrEqual(4);
    expect(dotsShown(34, 0.15)).toBeLessThan(34);
    expect(dotsShown(34, 0.35)).toBe(34);
    expect(dotsShown(34, 1)).toBe(34);
  });
});
