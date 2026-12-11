import { describe, expect, it } from "vitest";
import { preferencesSchema } from "../domain";
import { groupLine } from "./prompt";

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
