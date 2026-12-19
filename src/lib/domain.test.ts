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
