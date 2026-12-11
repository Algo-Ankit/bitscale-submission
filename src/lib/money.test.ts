import { describe, expect, it } from "vitest";
import { money } from "./money";

describe("money", () => {
  it("shows rupees with Indian grouping", () => {
    expect(money(4800, "in")).toBe("₹4,800");
    expect(money(120000, "IN")).toBe("₹1,20,000");
  });

  it("rounds away float noise from per-person maths", () => {
    expect(money(4.1 * 3, "fr")).toBe("€12");
  });

  it("falls back to a plain number when the country is unknown", () => {
    expect(money(2500)).toBe("2,500");
    expect(money(2500, "zz")).toBe("2,500");
  });
});
