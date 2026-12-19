import { describe, expect, it } from "vitest";
import { preferencesSchema } from "../domain";
import { SYSTEM_PROMPT, groupLine } from "./prompt";

describe("group size", () => {
  it("says nothing extra for one person", () => {
    expect(groupLine(1)).toBeUndefined();
  });

  it("counts the rides a group needs", () => {
    expect(groupLine(4)).toContain("2 autos or 1 cab");
    expect(groupLine(5)).toContain("2 autos or 2 cabs");
  });

  it("defaults to one person and rejects silly counts", () => {
    const base = { city: "Pune", budget: 500, available_time: "3 hours" };
    expect(preferencesSchema.parse(base).people).toBe(1);
    expect(preferencesSchema.safeParse({ ...base, people: 0 }).success).toBe(false);
    expect(preferencesSchema.safeParse({ ...base, people: 2.5 }).success).toBe(false);
    expect(preferencesSchema.safeParse({ ...base, people: 21 }).success).toBe(false);
  });
});

describe("any day, as Outplan", () => {
  it("speaks as Outplan and never assumes Saturday", () => {
    expect(SYSTEM_PROMPT).toContain("You are Outplan");
    expect(SYSTEM_PROMPT).not.toMatch(/saturday/i);
    expect(groupLine(4)).not.toMatch(/saturday/i);
  });

  it("takes an optional day and time zone, checked at the boundary", () => {
    const base = { city: "Pune", budget: 500, available_time: "3 hours" };
    expect(preferencesSchema.parse({ ...base, date: "2026-12-21", timezone: "Asia/Kolkata" })).toMatchObject({ date: "2026-12-21" });
    expect(preferencesSchema.parse({ ...base, date: "" }).date).toBeUndefined();
    expect(preferencesSchema.safeParse({ ...base, date: "21-12-2026" }).success).toBe(false);
    expect(preferencesSchema.safeParse({ ...base, date: "2026-13-01" }).success).toBe(false);
    expect(preferencesSchema.safeParse({ ...base, timezone: "x".repeat(65) }).success).toBe(false);
    expect(preferencesSchema.safeParse({ ...base, timezone: "Not/AZone" }).success).toBe(false);
  });
});

describe("time zone bound", () => {
  it("refuses a huge time zone string", () => {
    const parsed = preferencesSchema.safeParse({ city: "Pune", budget: 500, available_time: "3 hours", timezone: "A".repeat(10_000) });
    expect(parsed.success).toBe(false);
  });
});

describe("lookups done before the AI starts", () => {
  it("tells the AI to use them instead of calling the same tools again", () => {
    expect(SYSTEM_PROMPT).toContain('If the request has an "Already looked up" section');
  });
});
