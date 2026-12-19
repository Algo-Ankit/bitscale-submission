import { describe, expect, it } from "vitest";
import { displaySpan, displayTime, usesTwelveHour } from "./display-time";

describe("displayTime", () => {
  it("shows a 12-hour clock in India and wherever no country is known", () => {
    expect(displayTime("16:00", "in")).toBe("4:00 PM");
    expect(displayTime("09:05", "IN")).toBe("9:05 AM");
    expect(displayTime("00:30", undefined)).toBe("12:30 AM");
    expect(displayTime("12:00", "in")).toBe("12:00 PM");
  });

  it("keeps the 24-hour clock where people use it", () => {
    expect(displayTime("16:00", "fr")).toBe("16:00");
    expect(displayTime("09:05", "de")).toBe("09:05");
  });

  it("returns odd input unchanged rather than inventing a time", () => {
    expect(displayTime("soon", "in")).toBe("soon");
  });
});

describe("displaySpan", () => {
  it("names the meridiem once when both ends share it", () => {
    expect(displaySpan("16:00", "21:00", "in")).toBe("4:00 to 9:00 PM");
    expect(displaySpan("11:30", "14:00", "in")).toBe("11:30 AM to 2:00 PM");
    expect(displaySpan("16:00", "21:00", "fr")).toBe("16:00 to 21:00");
  });
});

describe("usesTwelveHour", () => {
  it("is true for India, the US and unknown, false for France", () => {
    expect(usesTwelveHour("in")).toBe(true);
    expect(usesTwelveHour("us")).toBe(true);
    expect(usesTwelveHour(undefined)).toBe(true);
    expect(usesTwelveHour("fr")).toBe(false);
  });
});
