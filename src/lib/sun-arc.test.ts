import { describe, expect, it } from "vitest";
import { arcPoint, arcProgress } from "./sun-arc";

describe("arcProgress", () => {
  it("places a time along the plan's span, clamped to its ends", () => {
    expect(arcProgress(16 * 60, 16 * 60, 21 * 60)).toBe(0);
    expect(arcProgress(21 * 60, 16 * 60, 21 * 60)).toBe(1);
    expect(arcProgress(18.5 * 60, 16 * 60, 21 * 60)).toBe(0.5);
    expect(arcProgress(10 * 60, 16 * 60, 21 * 60)).toBe(0);
    expect(arcProgress(23 * 60, 16 * 60, 21 * 60)).toBe(1);
  });

  it("handles a plan that runs past midnight", () => {
    expect(arcProgress(0, 22 * 60, 2 * 60)).toBe(0.5);
  });

  it("is 0 for an empty span", () => {
    expect(arcProgress(600, 600, 600)).toBe(0);
  });
});

describe("arcPoint", () => {
  it("rises from the left edge to a peak in the middle and back down", () => {
    const start = arcPoint(0);
    const peak = arcPoint(0.5);
    const end = arcPoint(1);
    expect(start.x).toBeLessThan(peak.x);
    expect(peak.x).toBeLessThan(end.x);
    expect(peak.y).toBeLessThan(start.y);
    expect(start.y).toBe(end.y);
  });
});
