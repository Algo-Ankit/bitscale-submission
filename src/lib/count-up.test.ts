import { describe, expect, it } from "vitest";
import { countUpValue } from "./count-up";

describe("countUpValue", () => {
  it("never goes below zero when the first frame is stamped before the start", () => {
    expect(countUpValue(670, -16, 760)).toBe(0);
    expect(countUpValue(670, -500, 760)).toBe(0);
  });

  it("never passes the target, even long after the end", () => {
    expect(countUpValue(670, 760, 760)).toBe(670);
    expect(countUpValue(670, 5000, 760)).toBe(670);
  });

  it("eases out: more than halfway at the halfway time", () => {
    const half = countUpValue(1000, 380, 760);
    expect(half).toBeGreaterThan(500);
    expect(half).toBeLessThan(1000);
  });

  it("handles a zero duration and a zero target", () => {
    expect(countUpValue(500, 0, 0)).toBe(500);
    expect(countUpValue(0, 300, 760)).toBe(0);
  });
});
