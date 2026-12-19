import { describe, expect, it } from "vitest";
import { hoursOn, openStatus } from "./opening-hours";

const at = (clock: string) => {
  const [h, m] = clock.split(":").map(Number);
  return h * 60 + m;
};

describe("opening hours on a Saturday", () => {
  it("reads a single daily range", () => {
    expect(openStatus("Mo-Su 09:00-22:00", "Sa", at("10:00"), at("11:30"))).toBe("open");
    expect(openStatus("Mo-Su 09:00-22:00", "Sa", at("08:00"), at("09:30"))).toBe("partial");
    expect(openStatus("Mo-Su 09:00-22:00", "Sa", at("22:30"), at("23:30"))).toBe("closed");
  });

  it("lets a later Saturday rule replace an earlier one", () => {
    const tag = "Mo-Fr 10:00-18:00; Sa,Su 12:00-23:00";
    expect(openStatus(tag, "Sa", at("10:00"), at("11:00"))).toBe("closed");
    expect(openStatus(tag, "Sa", at("19:00"), at("20:30"))).toBe("open");
  });

  it("knows a day off", () => {
    expect(openStatus("Mo-Fr 09:00-17:00; Sa off", "Sa", at("10:00"), at("11:00"))).toBe("closed");
    expect(openStatus("Mo-Fr 09:00-17:00", "Sa", at("10:00"), at("11:00"))).toBe("closed");
  });

  it("handles split shifts, wrap-around days and overnight hours", () => {
    expect(openStatus("Sa 12:00-15:00,19:00-23:00", "Sa", at("16:00"), at("17:00"))).toBe("closed");
    expect(openStatus("Fr-Mo 11:00-23:00", "Sa", at("12:00"), at("13:00"))).toBe("open");
    expect(openStatus("Mo-Su 18:00-02:00", "Sa", at("22:00"), at("23:30"))).toBe("open");
    expect(openStatus("24/7", "Sa", at("03:00"), at("04:00"))).toBe("open");
  });

  it("BUG-12: counts the previous day's hours that run past midnight", () => {
    expect(openStatus("Fr 18:00-02:00", "Sa", at("01:00"), at("01:30"))).toBe("open");
    expect(openStatus("Mo-Su 18:00-02:00", "Sa", at("00:30"), at("01:30"))).toBe("open");
    expect(openStatus("Fr 18:00-02:00", "Sa", at("01:30"), at("03:00"))).toBe("partial");
    expect(openStatus("Fr 18:00-02:00", "Sa", at("03:00"), at("04:00"))).toBe("closed");
    expect(openStatus("Su 20:00-01:00", "Mo", at("00:00"), at("00:45"))).toBe("open");
    expect(openStatus("Fr 10:00-18:00", "Sa", at("01:00"), at("02:00"))).toBe("closed");
    expect(openStatus("Mo-Su 18:00-49:59", "Tu", at("23:00"), at("23:30"))).toBe("open");
    expect(hoursOn("Mo-Su 18:00-49:59", "Tu")?.every((span) => span.to <= 50 * 60)).toBe(true);
  });

  it("says unknown rather than guess", () => {
    expect(openStatus(undefined, "Sa", 600, 660)).toBe("unknown");
    expect(openStatus("Mo-Sa 09:00-sunset", "Sa", 600, 660)).toBe("unknown");
    expect(openStatus("Jan-Mar Sa 10:00-12:00", "Sa", 600, 660)).toBe("unknown");
    expect(hoursOn("PH off; Sa 10:00-12:00", "Sa")).toBeUndefined();
  });

  it("treats a tag it cannot fully read as unknown, never closed", () => {
    expect(openStatus("Mo-Fr 10:00-18:00, Sa 10:00-14:00", "Sa", 11 * 60, 12 * 60)).toBe("unknown");
    expect(openStatus("Mo - Su 10:00-22:00", "Sa", 11 * 60, 12 * 60)).toBe("unknown");
  });

  it("allows spaces around the dash in a time span", () => {
    expect(openStatus("Mo-Su 10:00 - 22:00", "Sa", 11 * 60, 12 * 60)).toBe("open");
  });
});
