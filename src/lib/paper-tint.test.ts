import { describe, expect, it } from "vitest";
import { dayPaperTint, isNightHour, PAPER_TINTS, paperTint } from "./paper-tint";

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
