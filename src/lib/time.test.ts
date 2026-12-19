import { describe, expect, it } from "vitest";
import { clockMinutes, formatClock, formatSpan, parseDuration } from "./time";

describe("parseDuration", () => {
  it.each([
    ["4 hours", 240],
    ["90 minutes", 90],
    ["2.5 hrs", 150],
    ["3h", 180],
    ["1 hour 30 min", 90],
    ["1 hour 30", 90],
    ["1h30", 90],
    ["1h 30", 90],
    ["90 min", 90],
    ["1:30", 90],
    ["2 to 3 hours", 180],
    ["4 hours in the morning", 240],
    ["4 hours from 10:00", 240],
    ["4 hours from 10am", 240],
    ["3 hours from 2pm", 180],
    ["5 hours, start at 4", 300],
    ["2 hours with 3 mates", 120],
    ["2 hrs 15", 135],
    ["1 hour and 30", 90],
    ["30.5 m", 31],
  ])("reads %s as %i minutes", (text, minutes) => {
    expect(parseDuration(text)).toBe(minutes);
  });

  it("returns null when no duration is present", () => {
    expect(parseDuration("all day-ish")).toBeNull();
    expect(parseDuration("30")).toBeNull();
    expect(parseDuration("from 10:00 to 14:00")).toBeNull();
    expect(parseDuration("start 12:00")).toBeNull();
    expect(parseDuration("10:00")).toBeNull();
  });

  it("stays fast on long junk input and refuses it", () => {
    for (const text of ["1h" + " ".repeat(16_000) + "x", "1".repeat(16_000)]) {
      const started = performance.now();
      expect(parseDuration(text)).toBeNull();
      expect(performance.now() - started).toBeLessThan(20);
    }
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
