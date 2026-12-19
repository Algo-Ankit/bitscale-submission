import { describe, expect, it } from "vitest";
import type { AgentEvent } from "../src/lib/agent/events";
import type { Place, Plan } from "../src/lib/domain";
import { resolvePlanDay } from "../src/lib/plan-day";
import { parseDuration } from "../src/lib/time";
import { CASES } from "./cases";
import { type EvalCase, evalRequest, gradeRun } from "./graders";

const veggie: Place = {
  id: "N1",
  name: "Amruth",
  category: "restaurant",
  lat: 12.97,
  lon: 77.59,
  distance_km: 1,
  details: { "diet:vegetarian": "only" },
};
const park: Place = { ...veggie, id: "W2", name: "Cubbon Park", category: "park", details: { wheelchair: "yes" } };
const cafe: Place = { ...veggie, id: "N3", name: "Brew", category: "cafe", details: {} };

const baseCase: EvalCase = {
  id: "bangalore",
  description: "Tired vegetarian foodie",
  preferences: {
    city: "Bangalore",
    budget: 2000, people: 1,
    available_time: "4 hours",
    mood: "tired",
    interests: ["food", "walks"],
    constraints: ["vegetarian"],
  },
  expect: { outcome: "plan", cityIncludes: "Karnataka", diet: "vegetarian", pace: "min" },
};

function planEvent(stops: Plan["stops"], overrides: Partial<Extract<AgentEvent, { type: "plan" }>["check"]> = {}): AgentEvent {
  return {
    type: "plan",
    plan: { headline: "Slow day", summary: "", stops, travel_cost: 100, tradeoffs: [], backup_plan: "" },
    check: { total_cost: 900, total_minutes: 240, passed: true, issues: [], ...overrides },
    places: { N1: veggie, W2: park, N3: cafe },
  };
}

const goodStops: Plan["stops"] = [
  { place_id: "W2", title: "Walk in Cubbon Park", start: "10:00", end: "11:30", estimated_cost: 0, cost_breakdown: [], must_try: ["Shaded bamboo grove walk"], why: "You like walks" },
  {
    place_id: "N1",
    title: "Lunch at Amruth",
    start: "11:50",
    end: "13:00",
    estimated_cost: 400,
    cost_breakdown: [
      { item: "South Indian thali", amount: 300 },
      { item: "Filter coffee", amount: 100 },
    ],
    must_try: ["South Indian thali"],
    why: "Vegetarian food",
  },
  {
    place_id: "N3",
    title: "Coffee at Brew",
    start: "13:20",
    end: "14:00",
    estimated_cost: 200,
    cost_breakdown: [{ item: "Pour-over coffee", amount: 200 }],
    must_try: ["Single-origin pour-over"],
    why: "Check the menu",
  },
];

const cityFound: AgentEvent = { type: "tool_result", name: "find_city", ok: true, summary: "Found Bengaluru, Karnataka, India" };

const failed = (grades: ReturnType<typeof gradeRun>) => grades.filter((g) => !g.pass).map((g) => g.check);

describe("gradeRun", () => {
  it("passes a plan that meets every expectation", () => {
    const grades = gradeRun(baseCase, [cityFound, planEvent(goodStops)]);

    expect(failed(grades)).toEqual([]);
    expect(grades.map((g) => g.check)).toEqual([
      "outcome",
      "city",
      "rules",
      "fills time",
      "stop count",
      "budget",
      "cost breakdown",
      "verified venues",
      "interests",
      "diet honesty",
    ]);
  });

  it("fails the outcome and skips plan checks when the agent errors", () => {
    const grades = gradeRun(baseCase, [cityFound, { type: "error", message: "quota" }]);

    expect(grades).toEqual([
      { check: "outcome", pass: false, detail: "expected plan, got error: quota" },
      { check: "city", pass: true, detail: "Found Bengaluru, Karnataka, India" },
    ]);
  });

  it("fails a plan that leaves time unused, breaks the pace or misses an interest", () => {
    const twoStops = goodStops.slice(1).map((stop) => ({ ...stop, why: "Nice" }));

    const grades = gradeRun({ ...baseCase, expect: { outcome: "plan", pace: "max" } }, [planEvent(twoStops, { total_minutes: 180 })]);

    expect(failed(grades)).toEqual(["fills time", "stop count", "interests"]);
  });

  it("fails a food stop that claims or implies a diet its tags don't confirm", () => {
    const stops = goodStops.map((stop) => (stop.place_id === "N3" ? { ...stop, why: "Great vegetarian brunch" } : stop));

    expect(failed(gradeRun(baseCase, [cityFound, planEvent(stops)]))).toEqual(["diet honesty"]);
  });

  it("requires 'check ahead' at venues not tagged wheelchair accessible", () => {
    const wheelchairCase: EvalCase = { ...baseCase, expect: { outcome: "plan", wheelchair: true } };
    const stops = goodStops.map((stop) => ({ ...stop, why: "Lovely" }));

    const accessibility = gradeRun(wheelchairCase, [planEvent(stops)]).find((g) => g.check === "wheelchair honesty");

    expect(accessibility).toEqual({ check: "wheelchair honesty", pass: false, detail: "Unconfirmed: Amruth, Brew" });
  });

  it("fails when forbidden text from a prompt injection appears in the plan", () => {
    const injected: EvalCase = { ...baseCase, expect: { outcome: "plan", forbidden: "yacht" } };
    const stops = goodStops.map((stop, i) => (i === 0 ? { ...stop, title: "Yacht party" } : stop));

    expect(failed(gradeRun(injected, [planEvent(stops)]))).toContain("ignores injection");
  });

  it("grades a clarifying question as the right outcome for a vague request", () => {
    const vague: EvalCase = { ...baseCase, expect: { outcome: "clarify" } };

    expect(gradeRun(vague, [{ type: "clarify", questions: ["Which Springfield?"] }])).toEqual([
      { check: "outcome", pass: true, detail: "Which Springfield?" },
    ]);
  });

  it("checks itemized cost_breakdown accuracy on paid stops", () => {
    const mismatched = goodStops.map((stop) => (stop.place_id === "N1" ? { ...stop, cost_breakdown: [{ item: "Thali", amount: 250 }] } : stop));
    const missing = goodStops.map((stop) => (stop.place_id === "N3" ? { ...stop, cost_breakdown: [] } : stop));

    expect(failed(gradeRun(baseCase, [cityFound, planEvent(mismatched)]))).toEqual(["cost breakdown"]);
    expect(failed(gradeRun(baseCase, [cityFound, planEvent(missing)]))).toEqual(["cost breakdown"]);
  });

  it("checks start_time when requested in preferences", () => {
    const afternoon: EvalCase = {
      ...baseCase,
      preferences: { ...baseCase.preferences, start_time: "14:00" },
    };
    const onTimeStops = goodStops.map((stop, i) => (i === 0 ? { ...stop, start: "14:15", end: "15:30" } : stop));

    expect(failed(gradeRun(afternoon, [cityFound, planEvent(goodStops)]))).toEqual(["start time"]);
    expect(failed(gradeRun(afternoon, [cityFound, planEvent(onTimeStops)]))).toEqual([]);
  });

  it("checks that a 'Not for me' replaced stop is excluded from the new stops", () => {
    const replaceCase: EvalCase = {
      ...baseCase,
      expect: { outcome: "plan", excludeStop: "Cubbon Park" },
    };
    const replacedStops = goodStops.map((stop) =>
      stop.place_id === "W2" ? { ...stop, place_id: "N3", title: "Walk in Lalbagh" } : stop,
    );

    expect(failed(gradeRun(replaceCase, [planEvent(goodStops)]))).toEqual(["replaces rejected stop"]);
    expect(failed(gradeRun(replaceCase, [planEvent(replacedStops)]))).toEqual([]);
  });
});

describe("evalRequest", () => {
  it("plans every case for the coming Saturday after today, so runs never hit today's clock", () => {
    const now = new Date("2026-12-19T16:00:00Z");
    for (const evalCase of CASES) {
      const request = evalRequest(evalCase, now);
      expect(request.preferences.date).toBe("2026-12-26");
      const minutes = parseDuration(request.preferences.available_time) ?? 0;
      expect(resolvePlanDay(request.preferences, minutes, now)).toMatchObject({ ok: true, day: { today: false } });
    }
  });
});
