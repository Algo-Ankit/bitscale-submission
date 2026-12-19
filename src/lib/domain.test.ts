import { describe, expect, it } from "vitest";
import { planRequestSchema } from "./domain";

const base = { city: "Bangalore", budget: 2000, available_time: "4 hours" };
const fails = (preferences: object, clarifications: unknown[] = []) =>
  !planRequestSchema.safeParse({ preferences: { ...base, ...preferences }, clarifications }).success;

describe("plan request bounds", () => {
  it("accepts a normal request", () => {
    expect(fails({ mood: "slow and cosy", interests: ["coffee"], constraints: ["no stairs"] })).toBe(false);
  });

  it("caps free text so nobody can stuff the AI prompt", () => {
    expect(fails({ mood: "x".repeat(301) })).toBe(true);
    expect(fails({ city: "x".repeat(101) })).toBe(true);
    expect(fails({ available_time: `4 hours${" and more".repeat(10)}` })).toBe(true);
    expect(fails({ interests: ["x".repeat(61)] })).toBe(true);
    expect(fails({ constraints: ["x".repeat(121)] })).toBe(true);
  });

  it("BUG-03: caps the time free at 14 hours and asks for at least 30 minutes", () => {
    const message = (available_time: string) =>
      planRequestSchema.safeParse({ preferences: { ...base, available_time } }).error?.issues[0]?.message;
    expect(message("9999 hours")).toBe("Plan for 14 hours or less.");
    expect(message("15 hours")).toBe("Plan for 14 hours or less.");
    expect(message("10 min")).toBe("Plan for at least 30 minutes.");
    expect(fails({ available_time: "14 hours" })).toBe(false);
    expect(fails({ available_time: "30 min" })).toBe(false);
  });

  it("BUG-07: takes swapped-out place ids as data, only in the planner's own id shape", () => {
    const parse = (exclude_place_ids: unknown) => planRequestSchema.safeParse({ preferences: base, exclude_place_ids });
    expect(parse(["N123", "W45", "R6"]).data?.exclude_place_ids).toEqual(["N123", "W45", "R6"]);
    expect(planRequestSchema.safeParse({ preferences: base }).data?.exclude_place_ids).toEqual([]);
    expect(parse(["Lunch"]).success).toBe(false);
    expect(parse(Array.from({ length: 41 }, (_, i) => `N${i}`)).success).toBe(false);
  });

  it("BUG-08: diet is a picked option", () => {
    expect(fails({ diet: "jain" })).toBe(false);
    expect(fails({ diet: "eggetarian" })).toBe(false);
    expect(fails({ diet: "keto" })).toBe(true);
  });

  it("caps how many interests and constraints one request can carry", () => {
    expect(fails({ interests: Array.from({ length: 13 }, (_, i) => `i${i}`) })).toBe(true);
    expect(fails({ constraints: Array.from({ length: 13 }, (_, i) => `c${i}`) })).toBe(true);
  });

  it("caps clarification questions and answers", () => {
    expect(fails({}, [{ question: "q", answer: "a".repeat(601) }])).toBe(true);
  });

  it("rejects an absurd budget", () => {
    expect(fails({ budget: 10_000_001 })).toBe(true);
    expect(fails({ budget: 10_000_000 })).toBe(false);
  });
});

describe("clarification round trip", () => {
  it("trims an over-long AI question instead of rejecting the user's answer", () => {
    const parsed = planRequestSchema.safeParse({ preferences: base, clarifications: [{ question: "q".repeat(400), answer: "yes" }] });
    expect(parsed.success).toBe(true);
    expect(parsed.success && parsed.data.clarifications[0].question).toHaveLength(300);
  });

  it("fits a replace-stop answer with a long title, place name and reason", () => {
    expect(fails({}, [{ question: "q", answer: "a".repeat(550) }])).toBe(false);
    expect(fails({}, [{ question: "q", answer: "a".repeat(601) }])).toBe(true);
  });
});
