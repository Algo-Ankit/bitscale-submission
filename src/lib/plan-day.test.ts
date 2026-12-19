import { describe, expect, it } from "vitest";
import {
  DEFAULT_TIMEZONE,
  dayChoices,
  defaultPlanDate,
  pickPlanDate,
  plannedWeekday,
  addDays,
  isTimeZone,
  isWeekend,
  nowMinutesIn,
  resolvePlanDay,
  todayIn,
  weekdayName,
  weekdayOf,
  zonedUnix,
} from "./plan-day";

describe("calendar helpers", () => {
  it("names the weekday of a date", () => {
    expect(weekdayOf("2026-12-19")).toBe("Sa");
    expect(weekdayOf("2026-12-21")).toBe("Mo");
    expect(weekdayName("2026-12-21")).toBe("Monday");
    expect(isWeekend("Su")).toBe(true);
    expect(isWeekend("Fr")).toBe(false);
  });

  it("adds days across months and years", () => {
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
  });

  it("reads today and the clock in the user's zone, not UTC", () => {
    const lateUtc = new Date("2026-12-19T20:00:00Z");
    expect(todayIn("Asia/Kolkata", lateUtc)).toBe("2026-12-20");
    expect(nowMinutesIn("Asia/Kolkata", lateUtc)).toBe(1 * 60 + 30);
    expect(todayIn("America/Los_Angeles", lateUtc)).toBe("2026-12-19");
  });

  it("accepts real time zones only", () => {
    expect(isTimeZone("Asia/Kolkata")).toBe(true);
    expect(isTimeZone("Mars/Olympus")).toBe(false);
    expect(DEFAULT_TIMEZONE).toBe("Asia/Kolkata");
  });

  it("turns a local date and time into a unix time using the zone's offset", () => {
    expect(zonedUnix("2026-12-21", "10:00", "Asia/Kolkata")).toBe(Date.UTC(2026, 11, 21, 4, 30) / 1000);
    expect(zonedUnix("2026-07-01", "10:00", "Europe/London")).toBe(Date.UTC(2026, 6, 1, 9, 0) / 1000);
  });
});

describe("resolvePlanDay", () => {
  const now = new Date("2026-12-19T04:30:00Z");

  it("plans today in India when no day is given", () => {
    expect(resolvePlanDay({}, 240, now)).toEqual({
      ok: true,
      day: { date: "2026-12-19", weekday: "Sa", name: "Saturday", timezone: "Asia/Kolkata", today: true, earliestStart: "10:10" },
    });
  });

  it("plans a picked later day with no earliest start", () => {
    expect(resolvePlanDay({ date: "2026-12-22", timezone: "Asia/Kolkata" }, 240, now)).toEqual({
      ok: true,
      day: { date: "2026-12-22", weekday: "Tu", name: "Tuesday", timezone: "Asia/Kolkata", today: false },
    });
  });

  it("refuses a day that has already passed where the user is", () => {
    expect(resolvePlanDay({ date: "2026-12-18" }, 240, now)).toEqual({ ok: false, message: "Pick today or a later day." });
  });

  it("refuses a day past the two-week forecast", () => {
    expect(resolvePlanDay({ date: "2027-01-02" }, 240, now)).toEqual({
      ok: false,
      message: "You can plan up to 2 weeks ahead, while the forecast still holds.",
    });
    expect(resolvePlanDay({ date: "2027-01-01" }, 240, now).ok).toBe(true);
  });

  it("refuses today when the time asked for no longer fits before 22:00", () => {
    const evening = new Date("2026-12-19T13:30:00Z");
    expect(resolvePlanDay({ date: "2026-12-19" }, 240, evening)).toEqual({
      ok: false,
      message: "There isn't enough of today left for that. Pick tomorrow, or plan for less time.",
    });
    expect(resolvePlanDay({ date: "2026-12-19" }, 120, evening).ok).toBe(true);
  });

  it("uses the user's own zone to decide what today is", () => {
    const result = resolvePlanDay({ date: "2026-12-18", timezone: "America/Los_Angeles" }, 60, now);
    expect(result).toMatchObject({ ok: true, day: { date: "2026-12-18", today: true, earliestStart: "20:40" } });
  });
});

describe("BUG-03: a plan can't run past midnight", () => {
  const now = new Date("2026-12-19T04:30:00Z");

  it("refuses a start time plus hours that ends after midnight, with a plain message", () => {
    expect(resolvePlanDay({ date: "2026-12-22", start_time: "21:00" }, 240, now)).toEqual({
      ok: false,
      message: "Plans have to end by midnight. Start earlier or plan for fewer hours.",
    });
  });

  it("allows 20:00 plus 4 hours, since the last stop can end between 23:45 and 23:55", () => {
    expect(resolvePlanDay({ date: "2026-12-22", start_time: "20:00" }, 240, now).ok).toBe(true);
    expect(resolvePlanDay({ date: "2026-12-22", start_time: "20:10" }, 240, now).ok).toBe(true);
    expect(resolvePlanDay({ date: "2026-12-22", start_time: "20:15" }, 240, now).ok).toBe(false);
    expect(resolvePlanDay({ date: "2026-12-22", start_time: "23:30" }, 30, now).ok).toBe(false);
  });

  it("accepts an evening plan that ends by 23:55", () => {
    expect(resolvePlanDay({ date: "2026-12-22", start_time: "20:00" }, 235, now).ok).toBe(true);
    expect(resolvePlanDay({ date: "2026-12-22", start_time: "21:00" }, 120, now).ok).toBe(true);
  });
});

describe("day picker", () => {
  it("offers a week of days starting today, with plain labels", () => {
    const choices = dayChoices(new Date("2026-12-19T04:30:00Z"), "Asia/Kolkata");
    expect(choices).toHaveLength(7);
    expect(choices.slice(0, 3)).toEqual([
      { date: "2026-12-19", label: "Today" },
      { date: "2026-12-20", label: "Tomorrow" },
      { date: "2026-12-21", label: "Mon 21" },
    ]);
    expect(choices[6]).toEqual({ date: "2026-12-25", label: "Fri 25" });
  });

  it("picks today by default, and tomorrow once it is evening", () => {
    expect(defaultPlanDate(new Date("2026-12-19T11:00:00Z"), "Asia/Kolkata")).toBe("2026-12-19");
    expect(defaultPlanDate(new Date("2026-12-19T12:30:00Z"), "Asia/Kolkata")).toBe("2026-12-20");
  });
});

describe("BUG-04: the day is worked out where the user is", () => {
  it("plans Sunday, not the Saturday that just ended, at 03:00 on Sunday in India", () => {
    const sundayEarlyIst = new Date("2026-12-19T21:30:00Z");
    const result = resolvePlanDay({}, 120, sundayEarlyIst);
    expect(result).toMatchObject({ ok: true, day: { date: "2026-12-20", weekday: "Su", today: true } });
    expect(resolvePlanDay({ date: "2026-12-19" }, 120, sundayEarlyIst)).toEqual({ ok: false, message: "Pick today or a later day." });
  });
});

describe("the day a plan shows and sends", () => {
  it("reads the weekday of a plan, and treats old links with no day as Saturday", () => {
    expect(plannedWeekday("2026-12-21")).toBe("Mo");
    expect(plannedWeekday(undefined)).toBe("Sa");
    expect(plannedWeekday("2026-99-99")).toBe("Sa");
  });

  it("sends the chip the person sees, never a day outside the week shown", () => {
    const morning = new Date("2026-12-19T06:00:00Z");
    expect(pickPlanDate("2026-12-21", "Asia/Kolkata", morning)).toBe("2026-12-21");
    expect(pickPlanDate("2026-12-29", "Asia/Kolkata", morning)).toBe("2026-12-19");
    expect(pickPlanDate("2026-12-18", "Asia/Kolkata", morning)).toBe("2026-12-19");
    expect(pickPlanDate(undefined, "Asia/Kolkata", new Date("2026-12-19T13:00:00Z"))).toBe("2026-12-20");
  });
});
