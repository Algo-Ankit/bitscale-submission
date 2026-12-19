import { describe, expect, it } from "vitest";
import { budgetLabel, CITY_PICKS, sameCity, usesRupees } from "./quick-picks";

describe("sameCity", () => {
  it("treats old and new names of an Indian city as the same place", () => {
    expect(sameCity("Bangalore", "Bengaluru")).toBe(true);
    expect(sameCity(" bengaluru ", "Bengaluru")).toBe(true);
    expect(sameCity("Bombay", "Mumbai")).toBe(true);
    expect(sameCity("New Delhi", "Delhi")).toBe(true);
    expect(sameCity("Gurgaon", "Delhi")).toBe(false);
    expect(sameCity("Paris, France", "Pune")).toBe(false);
    expect(sameCity("", "Pune")).toBe(false);
  });
});

describe("usesRupees", () => {
  it("shows rupees for an empty city or an Indian quick-pick city, and plain numbers elsewhere", () => {
    expect(usesRupees("")).toBe(true);
    expect(usesRupees("Bangalore")).toBe(true);
    expect(usesRupees("Mumbai")).toBe(true);
    expect(usesRupees("Paris, France")).toBe(false);
  });
});

describe("budgetLabel", () => {
  it("formats the amount the Indian way, with or without the rupee sign", () => {
    expect(budgetLabel(1500, true)).toBe("₹1,500");
    expect(budgetLabel(150000, true)).toBe("₹1,50,000");
    expect(budgetLabel(800, false)).toBe("800");
  });
});

describe("CITY_PICKS", () => {
  it("offers a few Indian cities first", () => {
    expect(CITY_PICKS[0]).toBe("Bengaluru");
    expect(CITY_PICKS.length).toBeLessThanOrEqual(4);
  });
});

describe("usesRupees for Indian cities beyond the quick picks", () => {
  it("knows the big Indian cities by their common names", () => {
    for (const city of ["Chennai", "Hyderabad", "Kolkata", "Calcutta", "Jaipur", "Gurugram", "Noida", "Kochi", "Goa"]) {
      expect(usesRupees(city), city).toBe(true);
    }
    expect(usesRupees("Hyderabad, Telangana")).toBe(true);
    expect(usesRupees("Dubai")).toBe(false);
  });
});
