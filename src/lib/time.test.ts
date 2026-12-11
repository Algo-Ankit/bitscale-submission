import { describe, expect, it } from "vitest";
import { clockMinutes, formatClock, formatSpan, nextSaturday, parseDuration } from "./time";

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

describe("formatClock", () => {
  it("formats minutes within the day as 24h HH:MM", () => {
    expect(formatClock(clockMinutes("10:15"))).toBe("10:15");
    expect(formatClock(0)).toBe("00:00");
    expect(formatClock(23 * 60 + 55)).toBe("23:55");
  });

  it("clamps negative and past-midnight values to valid 24h clock strings", () => {
    expect(formatClock(-30)).toBe("00:00");
    expect(formatClock(24 * 60 + 15)).toBe("23:59");
    expect(formatClock(24 * 60)).toBe("23:59");
  });
});

describe("formatSpan", () => {
  it.each([
    [45, "45 min"],
    [60, "1h"],
    [90, "1h 30m"],
    [0, "0 min"],
  ])("formats %i minutes as %s", (minutes, text) => {
    expect(formatSpan(minutes)).toBe(text);
  });
});
