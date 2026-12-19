import { describe, expect, it } from "vitest";
import { dayPaperTint, isNightHour, PAPER_TINTS, paperTint, planIsNight, stopsWindow } from "./paper-tint";

describe("paperTint", () => {
  it("uses the morning, afternoon and evening paper at the middle of each part of the day", () => {
    expect(paperTint(8)).toBe(PAPER_TINTS.morning);
    expect(paperTint(13.5)).toBe(PAPER_TINTS.afternoon);
    expect(paperTint(17.5)).toBe(PAPER_TINTS.evening);
    expect(paperTint(22)).toBe(PAPER_TINTS.night);
    expect(paperTint(2)).toBe(PAPER_TINTS.night);
  });

  it("blends smoothly across a boundary instead of jumping", () => {
    const edge = paperTint(11);
    expect(edge).not.toBe(PAPER_TINTS.morning);
    expect(edge).not.toBe(PAPER_TINTS.afternoon);
  });

  it("wraps hours past midnight and survives bad input", () => {
    expect(paperTint(26)).toBe(paperTint(2));
    expect(paperTint(-2)).toBe(paperTint(22));
    expect(paperTint(Number.NaN)).toBe(PAPER_TINTS.afternoon);
  });

  it("always returns a six-digit hex colour", () => {
    for (let hour = 0; hour < 24; hour += 0.25) expect(paperTint(hour)).toMatch(/^#[0-9a-f]{6}$/);
  });
});

describe("isNightHour", () => {
  it("is night from 7 PM to before 5 AM", () => {
    expect(isNightHour(18.99)).toBe(false);
    expect(isNightHour(19)).toBe(true);
    expect(isNightHour(4.9)).toBe(true);
    expect(isNightHour(5)).toBe(false);
    expect(isNightHour(Number.NaN)).toBe(false);
  });
});

describe("dayPaperTint", () => {
  it("never returns the night paper, so the light theme stays readable at night hours", () => {
    expect(dayPaperTint(22)).toBe(PAPER_TINTS.evening);
    expect(dayPaperTint(3)).toBe(PAPER_TINTS.evening);
    expect(dayPaperTint(8)).toBe(PAPER_TINTS.morning);
  });
});

describe("planIsNight", () => {
  it("is night when most of the plan's hours fall after 7 PM or before 5 AM", () => {
    expect(planIsNight({ from: 19, to: 23 })).toBe(true);
    expect(planIsNight({ from: 18, to: 22 })).toBe(true);
    expect(planIsNight({ from: 21, to: 26 })).toBe(true);
  });

  it("stays day when most of the plan is in daylight", () => {
    expect(planIsNight({ from: 16, to: 21 })).toBe(false);
    expect(planIsNight({ from: 10, to: 14 })).toBe(false);
    expect(planIsNight({ from: 17, to: 21 })).toBe(false);
  });

  it("handles plans that cross midnight and early mornings", () => {
    expect(planIsNight({ from: 22, to: 1 })).toBe(true);
    expect(planIsNight({ from: 4, to: 8 })).toBe(false);
  });

  it("is day with no window or a broken one", () => {
    expect(planIsNight(undefined)).toBe(false);
    expect(planIsNight({ from: Number.NaN, to: 20 })).toBe(false);
    expect(planIsNight({ from: 20, to: 20 })).toBe(true);
    expect(planIsNight({ from: 12, to: 12 })).toBe(false);
    expect(planIsNight({ from: 0, to: 1e9 })).toBe(false);
  });
});

describe("stopsWindow", () => {
  it("runs from the first start to the last end", () => {
    expect(stopsWindow([{ start: "19:30", end: "20:30" }, { start: "21:00", end: "23:15" }])).toEqual({ from: 19.5, to: 23.25 });
    expect(stopsWindow([])).toBeUndefined();
  });
});
