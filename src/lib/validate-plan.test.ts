import { describe, expect, it } from "vitest";
import type { Place, Plan } from "./domain";
import { validatePlan } from "./validate-plan";

const cubbonPark: Place = {
  id: "osm:way/1",
  name: "Cubbon Park",
  category: "park",
  lat: 12.9763,
  lon: 77.5929,
  distance_km: 1,
  details: {},
};
const cafeNearby: Place = { ...cubbonPark, id: "osm:node/2", name: "Matteo", category: "cafe", lat: 12.9719, lon: 77.6012 };

const places = new Map([cubbonPark, cafeNearby].map((p) => [p.id, p]));

function plan(stops: Partial<Plan["stops"][number]>[], travel_cost = 100): Plan {
  return {
    headline: "Slow Saturday",
    summary: "Easy and green.",
    travel_cost,
    tradeoffs: [],
    backup_plan: "Stay in the cafe.",
    stops: stops.map((s) => ({ title: "Stop", start: "10:00", end: "11:00", estimated_cost: 0, why: "Fits", ...s })),
  };
}

const rules = { budget: 2000, availableMinutes: 60, places };
const fourHours = { ...rules, availableMinutes: 240 };

describe("validatePlan", () => {
  it("accepts a feasible plan and reports totals", () => {
    const check = validatePlan(
      plan([
        { place_id: cubbonPark.id, start: "10:00", end: "11:00", estimated_cost: 0 },
        { place_id: cafeNearby.id, start: "11:30", end: "12:30", estimated_cost: 600 },
        { title: "Home film night", start: "13:00", end: "14:00" },
      ]),
      fourHours,
    );

    expect(check).toEqual({ total_cost: 700, total_minutes: 240, issues: [] });
  });

  it("warns when slightly over budget so the trade-off gets explained", () => {
    const check = validatePlan(plan([{ place_id: cafeNearby.id, estimated_cost: 2050 }]), rules);

    expect(check.issues).toEqual([
      { severity: "warning", message: "Plan costs 2150, slightly over the 2000 budget. Explain why in tradeoffs." },
    ]);
  });

  it("rejects a plan well over budget", () => {
    const check = validatePlan(plan([{ place_id: cafeNearby.id, estimated_cost: 3000 }]), rules);

    expect(check.issues).toEqual([
      { severity: "error", message: "Plan costs 3100 but the budget is 2000. Cut 1100." },
    ]);
  });

  it("rejects a plan longer than the time the user has", () => {
    const check = validatePlan(plan([{ place_id: cubbonPark.id, start: "10:00", end: "12:00" }]), rules);

    expect(check.issues).toEqual([
      { severity: "error", message: "Plan spans 120 min but the user only has 60 min." },
    ]);
  });

  it("rejects a plan that leaves more than 15 minutes of the user's time unused", () => {
    const check = validatePlan(plan([{ place_id: cubbonPark.id }]), { ...rules, availableMinutes: 90 });

    expect(check.issues).toEqual([
      { severity: "error", message: "Plan spans 60 min but the user has 90 min. Fill the time: extend stops or add one." },
    ]);
  });

  it("rejects too few stops for the time: one stop per 90 minutes at least", () => {
    const check = validatePlan(
      plan([
        { place_id: cubbonPark.id, start: "10:00", end: "12:00" },
        { place_id: cafeNearby.id, start: "12:30", end: "14:00" },
      ]),
      fourHours,
    );

    expect(check.issues).toEqual([
      { severity: "error", message: "Plan has 2 stops but 240 min needs 3 to 4. Add a stop." },
    ]);
  });

  it("rejects too many stops for the time: one stop per 60 minutes at most", () => {
    const check = validatePlan(
      plan([
        { title: "Walk", start: "10:00", end: "10:30" },
        { title: "Coffee", start: "10:30", end: "11:00" },
      ]),
      rules,
    );

    expect(check.issues).toEqual([
      { severity: "error", message: "Plan has 2 stops but 60 min needs 1. Merge or drop a stop." },
    ]);
  });

  it("rejects a stop too short to enjoy (under 30 minutes)", () => {
    const check = validatePlan(
      plan([
        { title: "Walk", start: "10:00", end: "11:35" },
        { title: "Tea", start: "11:50", end: "12:00" },
      ]),
      { ...rules, availableMinutes: 120 },
    );

    expect(check.issues).toEqual([{ severity: "error", message: '"Tea" lasts only 10 min. Give every stop at least 30 min.' }]);
  });

  it("rejects a stop that starts before the previous one ends", () => {
    const check = validatePlan(
      plan([
        { title: "Walk", place_id: cubbonPark.id, start: "10:00", end: "11:00" },
        { title: "Coffee", place_id: cubbonPark.id, start: "10:30", end: "12:00" },
      ]),
      { ...rules, availableMinutes: 120 },
    );

    expect(check.issues).toEqual([{ severity: "error", message: '"Coffee" starts before "Walk" ends.' }]);
  });

  it("rejects a stop that ends before it starts", () => {
    const check = validatePlan(plan([{ title: "Coffee", start: "11:00", end: "10:00" }]), rules);

    expect(check.issues).toContainEqual({ severity: "error", message: '"Coffee" ends before it starts.' });
  });

  it("rejects places that did not come from search results", () => {
    const check = validatePlan(plan([{ title: "Mystery bar", place_id: "osm:node/999" }]), rules);

    expect(check.issues).toEqual([
      { severity: "error", message: '"Mystery bar" uses unknown place_id "osm:node/999". Only use ids returned by search_places.' },
    ]);
  });

  it("allows a generic stop without a place when no venue was found", () => {
    expect(validatePlan(plan([{ title: "Home movie night" }]), rules).issues).toEqual([]);
  });

  it("rejects gaps too short to travel between venues (~1 km apart)", () => {
    const check = validatePlan(
      plan([
        { title: "Walk", place_id: cubbonPark.id, start: "10:00", end: "11:00" },
        { title: "Coffee", place_id: cafeNearby.id, start: "11:05", end: "12:00" },
      ]),
      { ...rules, availableMinutes: 120 },
    );

    expect(check.issues).toEqual([
      { severity: "error", message: 'Only 5 min to get from "Walk" to "Coffee" (1.0 km). Allow about 15 min.' },
    ]);
  });
});
