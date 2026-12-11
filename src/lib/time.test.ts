import { describe, expect, it } from "vitest";
import { nextSaturday, parseDuration } from "./time";

describe("parseDuration", () => {
  it.each([
    ["4 hours", 240],
    ["90 minutes", 90],
    ["2.5 hrs", 150],
    ["3h", 180],
    ["1 hour 30 min", 90],
  ])("reads %s as %i minutes", (text, minutes) => {
    expect(parseDuration(text)).toBe(minutes);
  });

  it("returns null when no duration is present", () => {
    expect(parseDuration("all day-ish")).toBeNull();
  });
});

describe("nextSaturday", () => {
  it("returns the coming Saturday for a weekday", () => {
    expect(nextSaturday(new Date("2026-12-09T10:00:00Z"))).toBe("2026-12-12");
  });

  it("returns today when today is Saturday", () => {
    expect(nextSaturday(new Date("2026-12-12T08:00:00Z"))).toBe("2026-12-12");
  });

  it("rolls over month ends", () => {
    expect(nextSaturday(new Date("2026-12-28T08:00:00Z"))).toBe("2027-01-02");
  });
});
