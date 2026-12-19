import { describe, expect, it } from "vitest";
import type { Place, Plan } from "./domain";
import { resolvePlanDay } from "./plan-day";
import { formatClock } from "./time";
import { type CheckIssue, firstStopWindow, moodForStopCount, stopRange, toPlanCheck, validatePlan as runValidator } from "./validate-plan";

const seenIssues: CheckIssue[] = [];

function validatePlan(...args: Parameters<typeof runValidator>) {
  const review = runValidator(...args);
  seenIssues.push(...review.issues);
  return { ...review, issues: review.issues.map(({ severity, message }) => ({ severity, message })) };
}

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
    headline: "Slow day",
    summary: "Easy and green.",
    travel_cost,
    tradeoffs: [],
    backup_plan: "Stay in the cafe.",
    stops: stops.map((s) => {
      const estimated_cost = s.estimated_cost ?? 0;
      const cost_breakdown = s.cost_breakdown ?? (estimated_cost > 0 ? [{ item: "Order", amount: estimated_cost }] : []);
      return {
        title: "Stop",
        start: "10:00",
        end: "11:00",
        estimated_cost,
        cost_breakdown,
        must_try: [],
        why: "Fits",
        ...s,
      };
    }),
  };
}

const rules = { budget: 2000, availableMinutes: 60, places, constraints: [] as string[], day: "Sa" as const };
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

  it("rejects a plan longer than the time the user has with exact target end time", () => {
    const check = validatePlan(plan([{ place_id: cubbonPark.id, start: "10:00", end: "12:00" }]), rules);

    expect(check.issues).toEqual([
      {
        severity: "error",
        message: "Plan spans 120 min (10:00–12:00) but the user only has 60 min. End the last stop by 11:00 (trim 60 min).",
      },
    ]);
  });

  it("rejects a plan that leaves more than 15 minutes of the user's time unused with target end window", () => {
    const check = validatePlan(plan([{ place_id: cubbonPark.id, start: "10:00", end: "12:15" }]), { ...rules, availableMinutes: 180 });

    expect(check.issues).toContainEqual({
      severity: "error",
      message: "Plan spans 135 min (10:00–12:15) but the user has 180 min. Extend stops so the last stop ends between 12:45 and 13:00 (add at least 30 min).",
    });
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

  it("rejects a stop too short to enjoy (under 30 minutes) with actionable shift guidance", () => {
    const check = validatePlan(
      plan([
        { title: "Walk", start: "10:00", end: "11:35" },
        { title: "Tea", start: "11:50", end: "12:00" },
      ]),
      { ...rules, availableMinutes: 120 },
    );

    expect(check.issues).toEqual([
      {
        severity: "error",
        message:
          '"Tea" lasts only 10 min (11:50–12:00). Give every stop at least 30 min — shorten earlier stops by at least 20 min and shift later stops earlier so the plan still finishes on time.',
      },
    ]);
  });

  it("enforces exact stop count for tired/relaxed and energetic/restless moods", () => {
    const fourStops = plan([
      { title: "Stop 1", start: "10:00", end: "10:45" },
      { title: "Stop 2", start: "11:00", end: "11:45" },
      { title: "Stop 3", start: "12:00", end: "12:45" },
      { title: "Stop 4", start: "13:00", end: "14:00" },
    ]);
    const check = validatePlan(fourStops, { ...fourHours, mood: "tired but wants to do something fun" });

    expect(check.issues).toEqual([
      { severity: "error", message: "Plan has 4 stops but 240 min for this mood needs 3. Merge or drop a stop." },
    ]);
    expect(stopRange(300, "curious and restless")).toEqual({ min: 5, max: 5 });
    expect(moodForStopCount("curious and restless", [{ answer: "Make it more relaxed" }])).toBe("");
  });

  it("rejects a stop that starts before the previous one ends", () => {
    const check = validatePlan(
      plan([
        { title: "Walk", start: "10:00", end: "11:00" },
        { title: "Coffee", start: "10:30", end: "12:00" },
      ]),
      { ...rules, availableMinutes: 120 },
    );

    expect(check.issues).toEqual([{ severity: "error", message: '"Coffee" starts before "Walk" ends.' }]);
  });

  it("rejects reusing the same place_id on more than one stop", () => {
    const check = validatePlan(
      plan([
        { title: "Morning walk", place_id: cubbonPark.id, start: "10:00", end: "11:00" },
        { title: "Second walk", place_id: cubbonPark.id, start: "11:00", end: "12:00" },
      ]),
      { ...rules, availableMinutes: 120 },
    );

    expect(check.issues).toEqual([
      { severity: "error", message: '"Second walk" repeats Cubbon Park (osm:way/1). Use each place at most once.' },
    ]);
  });

  it("rejects a stop that ends before it starts", () => {
    const check = validatePlan(plan([{ title: "Coffee", start: "11:00", end: "10:00" }]), rules);

    expect(check.issues).toContainEqual({ severity: "error", message: '"Coffee" ends before it starts.' });
  });

  it("BUG-03: tells the AI that a stop past midnight must end by 23:55, and the user in plain words", () => {
    const review = runValidator(plan([{ title: "Late drinks", start: "22:00", end: "00:30" }]), { ...rules, availableMinutes: 150 });
    const issue = review.issues.find((item) => item.message.includes("Late drinks"));
    expect(issue).toEqual({
      severity: "error",
      message: '"Late drinks" runs past midnight (22:00 to 00:30). Every stop must end by 23:55 on the same day.',
      user_message: '"Late drinks" runs past midnight, and the last stop has to end by 11:55 PM.',
    });
    expect(review.issues.some((item) => /-\d+ min/.test(item.user_message))).toBe(false);
  });

  it("BUG-03: flags a next stop that starts after midnight as past midnight, not as an overlap", () => {
    const review = runValidator(
      plan([
        { title: "Dinner", start: "21:00", end: "23:00" },
        { title: "Dessert", start: "00:10", end: "01:00" },
      ]),
      { ...rules, availableMinutes: 240 },
    );
    expect(review.issues.map((item) => item.user_message)).toContain('"Dessert" starts after midnight, and the last stop has to end by 11:55 PM.');
    expect(review.issues.some((item) => item.message.includes("starts before"))).toBe(false);
    expect(review.issues.some((item) => /-\d+ min/.test(item.message))).toBe(false);
    expect(review.total_minutes).toBe(240);
  });

  it("BUG-03: never reports a negative plan length for out-of-order stops", () => {
    const review = runValidator(
      plan([
        { title: "A", start: "18:00", end: "19:00" },
        { title: "B", start: "07:30", end: "08:30" },
      ]),
      { ...rules, availableMinutes: 120 },
    );
    expect(review.total_minutes).toBeGreaterThanOrEqual(0);
    expect(review.issues.some((item) => /-\d+/.test(item.user_message))).toBe(false);
    expect(review.issues.some((item) => item.severity === "error")).toBe(true);
  });

  it("never asks for more stops than it allows (91 to 119 minutes used to need 2 to 1)", () => {
    expect(stopRange(100)).toEqual({ min: 2, max: 2 });
    expect(stopRange(115)).toEqual({ min: 2, max: 2 });
  });

  it("BUG-03: a late start near midnight is told to start earlier, never to end at 23:59", () => {
    const review = runValidator(
      plan([
        { title: "A", start: "20:30", end: "21:45" },
        { title: "B", start: "21:45", end: "22:50" },
        { title: "C", start: "22:50", end: "23:55" },
      ]),
      { ...rules, availableMinutes: 240, startTime: "20:00" },
    );
    const errors = review.issues.filter((item) => item.severity === "error").map((item) => item.message).join("\n");
    expect(errors).not.toMatch(/23:59/);
    expect(errors).toMatch(/Start the first stop between 20:00 and 20:10/);
  });

  it("BUG-03: every start time and length the form accepts has a plan that passes", () => {
    const today = new Date("2026-12-19T04:30:00Z");
    let checked = 0;
    for (let start = 0; start <= 23 * 60 + 55; start += 25) {
      for (let available = 30; available <= 840; available += 35) {
        const startTime = formatClock(start);
        if (!resolvePlanDay({ date: "2026-12-22", start_time: startTime }, available, today).ok) continue;
        const { min } = stopRange(available);
        const { early, latest } = firstStopWindow(startTime, available);
        for (const first of [early, latest]) {
          const length = Math.max(Math.ceil((available - 15) / 5) * 5, min * 30);
          const each = Math.floor(length / min / 5) * 5;
          const stops = Array.from({ length: min }, (_, i) => ({
            title: `Stop ${i + 1}`,
            start: formatClock(first + i * each),
            end: formatClock(i === min - 1 ? first + length : first + (i + 1) * each),
          }));
          const review = runValidator(plan(stops), { ...rules, availableMinutes: available, startTime });
          expect(review.issues.filter((item) => item.severity === "error"), `${startTime} + ${available} min from ${formatClock(first)}`).toEqual([]);
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThan(500);
  });

  it("rejects places that did not come from search results", () => {
    const check = validatePlan(plan([{ title: "Mystery bar", place_id: "osm:node/999" }]), rules);

    expect(check.issues).toEqual([
      { severity: "error", message: '"Mystery bar" uses unknown place_id "osm:node/999". Only use ids returned by search_places.' },
    ]);
  });

  it("checks opening hours on the day being planned", () => {
    const shut: Place = { ...cafeNearby, id: "osm:node/4", details: { opening_hours: "Tu-Su 10:00-22:00" } };
    const monday = { ...rules, day: "Mo" as const, places: new Map([...places, [shut.id, shut]]) };

    expect(validatePlan(plan([{ title: "Lunch", place_id: shut.id, start: "11:00", end: "12:00" }]), monday).issues).toContainEqual({
      severity: "error",
      message: '"Lunch" (Matteo) is closed on Monday 11:00-12:00 (hours: Tu-Su 10:00-22:00). Move it to an open slot or pick another place.',
    });
    expect(validatePlan(plan([{ title: "Lunch", place_id: shut.id, start: "11:00", end: "12:00" }]), { ...monday, day: "Tu" }).issues).toEqual([]);
  });

  it("refuses a plan for today that starts before the user can get going", () => {
    const today = { ...rules, notBefore: "10:30" };

    expect(validatePlan(plan([{ start: "10:00", end: "11:00" }]), today).issues).toContainEqual({
      severity: "error",
      message: "This plan is for today, so the first stop must start at 10:30 or later, not 10:00.",
    });
    expect(validatePlan(plan([{ start: "10:30", end: "11:30" }]), today).issues).toEqual([]);
  });

  it("rejects a stop at a place that is closed or only partly open at that hour", () => {
    const bar: Place = { ...cafeNearby, id: "osm:node/3", details: { opening_hours: "Mo-Fr 10:00-22:00; Sa 18:00-23:00" } };
    const withBar = { ...rules, places: new Map([...places, [bar.id, bar]]) };

    expect(validatePlan(plan([{ title: "Drinks", place_id: bar.id, start: "11:00", end: "12:00" }]), withBar).issues).toContainEqual({
      severity: "error",
      message: '"Drinks" (Matteo) is closed on Saturday 11:00-12:00 (hours: Mo-Fr 10:00-22:00; Sa 18:00-23:00). Move it to an open slot or pick another place.',
    });
    expect(validatePlan(plan([{ title: "Drinks", place_id: bar.id, start: "17:30", end: "18:30" }]), withBar).issues).toContainEqual({
      severity: "error",
      message: '"Drinks" (Matteo) is only open for part of 17:30-18:30 on Saturday (hours: Mo-Fr 10:00-22:00; Sa 18:00-23:00). Fit the stop inside its hours.',
    });
    expect(
      validatePlan(plan([{ title: "Drinks", place_id: bar.id, start: "19:00", end: "20:00" }]), withBar).issues.some((issue) =>
        issue.message.includes("open"),
      ),
    ).toBe(false);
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
      { severity: "error", message: 'Only 5 min to get from "Walk" to "Coffee" (1.0 km). Allow 15 min: start "Coffee" at 11:15 or later.' },
    ]);
  });

  it("rounds the travel allowance up to 5 minutes, matching the plan's 5-minute clock", () => {
    const farCafe: Place = { ...cafeNearby, id: "osm:node/3", lat: cubbonPark.lat + 0.0126, lon: cubbonPark.lon };
    const check = validatePlan(
      plan([
        { title: "Walk", place_id: cubbonPark.id, start: "10:00", end: "11:00" },
        { title: "Coffee", place_id: farCafe.id, start: "11:15", end: "12:00" },
      ]),
      { ...rules, availableMinutes: 120, places: new Map([...places, [farCafe.id, farCafe]]) },
    );

    expect(check.issues).toEqual([
      { severity: "error", message: 'Only 15 min to get from "Walk" to "Coffee" (1.4 km). Allow 20 min: start "Coffee" at 11:20 or later.' },
    ]);
  });

  it("requires 'check ahead' at venues not tagged accessible when the user needs wheelchair access", () => {
    const check = validatePlan(plan([{ title: "Tea", place_id: cafeNearby.id, why: "Lovely tea" }]), {
      ...rules,
      constraints: ["wheelchair user"],
    });

    expect(check.issues).toEqual([
      { severity: "error", message: '"Tea": Matteo is not tagged wheelchair accessible. Say "check ahead" in its why.' },
    ]);
  });

  it("requires 'check the menu' at food venues not tagged for the user's diet", () => {
    const flagged = validatePlan(plan([{ place_id: cafeNearby.id, why: "Check the menu for vegan dishes" }]), {
      ...rules,
      constraints: ["vegan"],
    });
    const unflagged = validatePlan(plan([{ title: "Lunch", place_id: cafeNearby.id, why: "Tasty" }]), {
      ...rules,
      constraints: ["vegan"],
    });

    expect(flagged.issues).toEqual([]);
    expect(unflagged.issues).toEqual([
      { severity: "error", message: '"Lunch": Matteo is not tagged diet:vegan. Say "check the menu" in its why.' },
    ]);
  });

  it("BUG-08: 'non-vegetarian is fine' turns on no veg rule", () => {
    const review = validatePlan(plan([{ title: "Lunch", place_id: cafeNearby.id, why: "Tasty" }]), {
      ...rules,
      constraints: ["non-vegetarian is fine"],
    });
    expect(review.issues).toEqual([]);
  });

  it("BUG-08: a picked diet wins, and Jain food always asks to check the menu", () => {
    const tagged = { ...cafeNearby, details: { "diet:vegetarian": "yes" } };
    const jain = runValidator(plan([{ title: "Lunch", place_id: tagged.id, why: "Tasty" }]), {
      ...rules,
      places: new Map([[tagged.id, tagged]]),
      diet: "jain",
    });
    expect(jain.issues.map((issue) => issue.user_message)).toEqual(["Matteo isn't listed as Jain-friendly. Check the menu before you go."]);
    const none = runValidator(plan([{ title: "Lunch", place_id: cafeNearby.id, why: "Tasty" }]), { ...rules, constraints: ["vegan"], diet: "any" });
    expect(none.issues).toEqual([]);
  });

  it("BUG-07: rejects a plan that brings back a place the user swapped out", () => {
    const review = runValidator(plan([{ title: "Coffee", place_id: cafeNearby.id }]), {
      ...rules,
      excludedPlaceIds: new Set([cafeNearby.id]),
    });
    expect(review.issues).toContainEqual({
      severity: "error",
      message: '"Coffee" uses Matteo, which the user asked to swap out. Pick a different place.',
      user_message: "Matteo is back in this plan, though you asked to swap it out.",
    });
  });

  describe("entry prices and bookings", () => {
    const louvre: Place = { ...cafeNearby, id: "W20", name: "Louvre", category: "museum", details: { fee: "yes" } };
    const gallery: Place = { ...cafeNearby, id: "N21", name: "Small Museum", category: "museum", details: {} };
    const freeMuseum: Place = { ...cafeNearby, id: "N22", name: "City Museum", category: "museum", details: { fee: "no" } };
    const studio: Place = { ...cafeNearby, id: "N23", name: "Studio 9", category: "gallery", details: { opening_hours: '"by appointment"' } };
    const tasting: Place = { ...cafeNearby, id: "N24", name: "Tasting Room", category: "restaurant", details: { reservation: "required" } };
    const where = new Map([louvre, gallery, freeMuseum, studio, tasting].map((place) => [place.id, place]));
    const check = (stop: Partial<Plan["stops"][number]>) => runValidator(plan([stop]), { ...rules, places: where }).issues;

    it("rejects a free stop at a place tagged as charging entry", () => {
      expect(check({ title: "Art", place_id: louvre.id, why: "Free and famous" })).toContainEqual({
        severity: "error",
        message: '"Art": Louvre is tagged as charging entry (fee=yes), but estimated_cost is 0. Add the adult ticket price to cost_breakdown.',
        user_message: "Louvre charges for entry, but this plan lists it as free.",
      });
      expect(check({ title: "Art", place_id: louvre.id, estimated_cost: 22, cost_breakdown: [{ item: "Adult ticket", amount: 22 }] })).toEqual([]);
    });

    it("asks for a ticket price at a museum or gallery listed as free with no tag saying so", () => {
      expect(check({ title: "Art", place_id: gallery.id, why: "Nice art" }).map((issue) => issue.severity)).toEqual(["error"]);
      expect(check({ title: "Art", place_id: freeMuseum.id, why: "Nice" })).toEqual([]);
      const claimed = check({ title: "Art", place_id: gallery.id, why: "Free entry, nice art" });
      expect(claimed).toEqual([
        { severity: "warning", message: expect.any(String), user_message: "Small Museum is listed as free. Entry may cost money, so check before you go." },
      ]);
    });

    it("never fails free landmarks, galleries or places whose tags mean free", () => {
      const free: { category: string; details: Record<string, string> }[] = [
        { category: "attraction", details: {} },
        { category: "gallery", details: {} },
        { category: "museum", details: { fee: "free" } },
        { category: "museum", details: { fee: "No " } },
        { category: "park", details: { fee: "none" } },
        { category: "park", details: { charge: "0" } },
        { category: "park", details: { fee: "no", charge: "₹25 camera" } },
        { category: "museum", details: { fee: "donations" } },
      ];
      for (const [i, { category, details }] of free.entries()) {
        const place: Place = { ...cafeNearby, id: `N4${i}`, name: "Gateway of India", category, details };
        const issues = runValidator(plan([{ place_id: place.id, why: "Sea views" }]), { ...rules, places: new Map([[place.id, place]]) }).issues;
        expect(issues, JSON.stringify(details) + category).toEqual([]);
      }
    });

    it("only explicit wording counts as free entry or booking ahead", () => {
      const museum: Place = { ...cafeNearby, id: "N60", name: "Big Museum", category: "museum", details: {} };
      const studio: Place = { ...cafeNearby, id: "N61", name: "Studio 9", category: "gallery", details: { opening_hours: '"appointment only"' } };
      const at = (place: Place, why: string) =>
        runValidator(plan([{ place_id: place.id, why, estimated_cost: place === studio ? 5 : 0, cost_breakdown: place === studio ? [{ item: "Entry", amount: 5 }] : [] }]), {
          ...rules,
          places: new Map([[place.id, place]]),
        }).issues.map((issue) => issue.severity);
      expect(at(museum, "A stress-free indoor escape with free Wi-Fi")).toEqual(["error"]);
      expect(at(museum, "Admission is free on Sundays... entry is free")).toEqual(["warning"]);
      expect(at(studio, "Next to the nature reserve, a book lover's corner")).toEqual(["error"]);
      expect(at(studio, "No booking needed, just walk in")).toEqual(["error"]);
      expect(at(studio, "Book ahead for a slot")).toEqual(["warning"]);
    });

    it("reads free charges, foreign appointment wording and mixed day-off rules", () => {
      const at = (category: string, details: Record<string, string>) => {
        const place: Place = { ...cafeNearby, id: "N62", name: "Spot", category, details };
        return runValidator(plan([{ place_id: place.id, why: "Nice", estimated_cost: 5, cost_breakdown: [{ item: "Entry", amount: 5 }] }]), {
          ...rules,
          places: new Map([[place.id, place]]),
        }).issues.map((issue) => issue.user_message);
      };
      const free = (details: Record<string, string>) =>
        runValidator(plan([{ place_id: "N63", why: "Nice" }]), { ...rules, places: new Map([["N63", { ...cafeNearby, id: "N63", category: "museum", details }]]) }).issues;
      expect(free({ charge: "0 EUR" })).toEqual([]);
      expect(free({ charge: "INR 0" })).toEqual([]);
      expect(free({ charge: "free" })).toEqual([]);
      expect(at("gallery", { opening_hours: "sur rendez-vous" })).toEqual(["Spot opens only by appointment."]);
      expect(at("gallery", { opening_hours: 'Mo-Sa sunrise-sunset; Su "by appointment"' })).toEqual([]);
      expect(at("gallery", { opening_hours: 'Su off; Mo-Sa "by appointment"' })).toEqual(["Spot opens only by appointment."]);
      expect(at("restaurant", { reservation: "required " })).toEqual(["Spot needs a booking."]);
    });

    it("checks very long opening_hours quickly", () => {
      const slow: Place = { ...cafeNearby, id: "N64", name: "Slow", category: "gallery", details: { opening_hours: " ".repeat(100_000) + "x", charge: " ".repeat(100_000) + "x" } };
      const started = performance.now();
      runValidator(plan([{ place_id: slow.id, why: "x" }]), { ...rules, places: new Map([[slow.id, slow]]) });
      expect(performance.now() - started).toBeLessThan(100);
    });

    it("a place open on weekdays and by appointment on Saturday is walk-in on Monday", () => {
      const shop: Place = { ...cafeNearby, id: "N50", name: "Print Shop", category: "gallery", details: { opening_hours: 'Mo-Fr 10:00-18:00; Sa "by appointment"' } };
      const issues = runValidator(plan([{ place_id: shop.id, why: "Nice" }]), { ...rules, day: "Mo", places: new Map([[shop.id, shop]]) }).issues;
      expect(issues).toEqual([]);
    });

    it("rejects an appointment-only place planned as walk-in, and asks to book ahead", () => {
      expect(check({ title: "Studio visit", place_id: studio.id, why: "Lovely prints" })).toContainEqual({
        severity: "error",
        message: '"Studio visit": Studio 9 opens only by appointment (hours: "by appointment"). Pick a walk-in place, or say "book ahead" in its why.',
        user_message: "Studio 9 opens only by appointment.",
      });
      expect(check({ title: "Studio visit", place_id: studio.id, why: "Book ahead: lovely prints", estimated_cost: 5, cost_breakdown: [{ item: "Entry", amount: 5 }] })).toEqual([
        { severity: "warning", message: expect.any(String), user_message: "Studio 9 opens only by appointment. Book before you go." },
      ]);
      expect(check({ title: "Dinner", place_id: tasting.id, why: "Great food", estimated_cost: 40, cost_breakdown: [{ item: "Menu", amount: 40 }] }).map((i) => i.user_message)).toEqual([
        "Tasting Room needs a booking.",
      ]);
    });
  });

  it("starts the day within 30 minutes of the time the user asked for", () => {
    const late = validatePlan(plan([{ start: "11:00", end: "12:00" }]), { ...rules, startTime: "10:00" });
    const onTime = validatePlan(plan([{ start: "10:15", end: "11:15" }]), { ...rules, startTime: "10:00" });

    expect(late.issues).toEqual([{ severity: "error", message: "The user wants to start around 10:00. Start the first stop between 10:00 and 10:30." }]);
    expect(onTime.issues).toEqual([]);
  });

  it("rejects outdoor stops during hours when rain is likely", () => {
    const hours = [
      { time: "10:00", conditions: "rain", temp_c: 20, rain_chance_pct: 70 },
      { time: "11:00", conditions: "cloudy", temp_c: 20, rain_chance_pct: 20 },
    ];
    const wet = validatePlan(plan([{ title: "Walk", place_id: cubbonPark.id, start: "10:00", end: "11:00" }]), { ...rules, weather: hours });
    const dry = validatePlan(plan([{ title: "Walk", place_id: cubbonPark.id, start: "11:00", end: "12:00" }]), { ...rules, weather: hours });
    const indoors = validatePlan(plan([{ place_id: cafeNearby.id, start: "10:00", end: "11:00" }]), { ...rules, weather: hours });

    expect(wet.issues).toEqual([
      { severity: "error", message: '"Walk" at Cubbon Park is outdoors while rain is likely (70% at 10:00). Move it to a dry hour or pick an indoor place.' },
    ]);
    expect(dry.issues).toEqual([]);
    expect(indoors.issues).toEqual([]);
  });

  it("rejects places explicitly tagged wheelchair=no even when why says check ahead", () => {
    const inaccessible: Place = { ...cafeNearby, id: "osm:node/9", name: "Stairs Cafe", details: { wheelchair: "no" } };
    const check = validatePlan(plan([{ title: "Tea", place_id: inaccessible.id, why: "Nice tea, check ahead for access" }]), {
      ...rules,
      places: new Map([...places, [inaccessible.id, inaccessible]]),
      constraints: ["wheelchair user"],
    });

    expect(check.issues).toEqual([
      { severity: "error", message: '"Tea": Stairs Cafe is tagged wheelchair=no (not wheelchair accessible). Pick an accessible place instead.' },
    ]);
  });

  it("rejects food venues explicitly tagged diet:vegetarian=no or diet:vegan=no even with check the menu", () => {
    const steakhouse: Place = { ...cafeNearby, id: "osm:node/10", name: "Steak House", category: "restaurant", details: { "diet:vegetarian": "no" } };
    const dairyCafe: Place = { ...cafeNearby, id: "osm:node/11", name: "Creamery", category: "cafe", details: { "diet:vegetarian": "yes", "diet:vegan": "no" } };
    const allPlaces = new Map([...places, [steakhouse.id, steakhouse], [dairyCafe.id, dairyCafe]]);

    const vegCheck = validatePlan(plan([{ title: "Lunch", place_id: steakhouse.id, why: "Check the menu" }]), {
      ...rules,
      places: allPlaces,
      constraints: ["vegetarian"],
    });
    const veganSteakCheck = validatePlan(plan([{ title: "Lunch", place_id: steakhouse.id, why: "Check the menu" }]), {
      ...rules,
      places: allPlaces,
      constraints: ["vegan"],
    });
    const veganDairyCheck = validatePlan(plan([{ title: "Coffee", place_id: dairyCafe.id, why: "Check the menu" }]), {
      ...rules,
      places: allPlaces,
      constraints: ["vegan"],
    });

    expect(vegCheck.issues).toEqual([
      { severity: "error", message: '"Lunch": Steak House is tagged diet:vegetarian=no. Pick a vegetarian-friendly place instead.' },
    ]);
    expect(veganSteakCheck.issues).toEqual([
      { severity: "error", message: '"Lunch": Steak House is tagged diet:vegetarian=no. Pick a vegan-friendly place instead.' },
    ]);
    expect(veganDairyCheck.issues).toEqual([
      { severity: "error", message: '"Coffee": Creamery is tagged diet:vegan=no. Pick a vegan-friendly place instead.' },
    ]);
  });

  it("requires itemized cost_breakdown summing to estimated_cost for paid stops", () => {
    const missing = validatePlan(plan([{ title: "Brunch", estimated_cost: 450, cost_breakdown: [] }]), rules);
    const mismatch = validatePlan(
      plan([
        {
          title: "Brunch",
          estimated_cost: 450,
          cost_breakdown: [
            { item: "Dosa", amount: 200 },
            { item: "Coffee", amount: 100 },
          ],
        },
      ]),
      rules,
    );
    const exactDecimals = validatePlan(
      plan([
        {
          title: "Cafe",
          estimated_cost: 7.3,
          cost_breakdown: [
            { item: "Espresso", amount: 2.5 },
            { item: "Croissant", amount: 4.8 },
          ],
        },
      ]),
      rules,
    );

    expect(missing.issues).toEqual([
      {
        severity: "error",
        message: '"Brunch" has estimated_cost 450 without a cost_breakdown. Add itemized cost_breakdown entries that sum to 450.',
      },
    ]);
    expect(mismatch.issues).toEqual([
      { severity: "error", message: '"Brunch" cost_breakdown sums to 300, which doesn\'t match estimated_cost 450.' },
    ]);
    expect(exactDecimals.issues).toEqual([]);
  });

  it("clamps late-night start_time window cleanly instead of emitting past-midnight clocks", () => {
    const check = validatePlan(plan([{ start: "22:00", end: "23:00" }]), { ...rules, startTime: "23:45" });

    expect(check.issues).toEqual([
      { severity: "error", message: "The user wants to start around 23:45. Start the first stop between 23:45 and 23:45." },
    ]);
  });

  it("rejects stop times that are not on 5-minute boundaries", () => {
    const check = validatePlan(plan([{ title: "Coffee", start: "10:01", end: "10:55" }]), rules);

    expect(check.issues).toEqual([
      {
        severity: "error",
        message: '"Coffee" uses unrounded times (10:01–10:55). Round every start and end to 5 minutes (e.g. 10:00–10:55).',
      },
    ]);
  });

  it("rejects consecutive stops that are too spread out and directs anchor search", () => {
    const acrossTown: Place = { ...cafeNearby, id: "osm:node/20", name: "Old Town Park", lat: cubbonPark.lat + 0.045, lon: cubbonPark.lon };
    const mediumHop: Place = { ...cafeNearby, id: "osm:node/21", name: "Midtown Cafe", lat: cubbonPark.lat + 0.027, lon: cubbonPark.lon };
    const map = new Map([...places, [acrossTown.id, acrossTown], [mediumHop.id, mediumHop]]);

    const spreadOut = validatePlan(
      plan([
        { title: "Coffee", place_id: cubbonPark.id, start: "10:00", end: "10:45" },
        { title: "Walk", place_id: acrossTown.id, start: "11:20", end: "12:00" },
      ]),
      { ...rules, availableMinutes: 120, places: map },
    );
    const relaxedTight = validatePlan(
      plan([
        { title: "Coffee", place_id: cubbonPark.id, start: "10:00", end: "10:45" },
        { title: "Midtown", place_id: mediumHop.id, start: "11:15", end: "12:00" },
      ]),
      { ...rules, availableMinutes: 120, places: map, mood: "relaxed", interests: ["coffee"] },
    );
    const energeticAllowed = validatePlan(
      plan([
        { title: "Coffee", place_id: cubbonPark.id, start: "10:00", end: "10:45" },
        { title: "Midtown", place_id: mediumHop.id, start: "11:15", end: "12:00" },
      ]),
      { ...rules, availableMinutes: 120, places: map, mood: "energetic", interests: ["coffee"] },
    );

    expect(spreadOut.issues).toEqual([
      {
        severity: "error",
        message:
          '"Coffee" (Cubbon Park) and "Walk" (Old Town Park) are 5.0 km apart — too spread out. Call search_places near Cubbon Park (lat 12.9763, lon 77.5929, radius_km: 1.5) to pick a stop in the same walkable neighborhood.',
      },
    ]);
    expect(relaxedTight.issues).toEqual([
      {
        severity: "error",
        message:
          '"Coffee" (Cubbon Park) and "Midtown" (Midtown Cafe) are 3.0 km apart — too spread out. Call search_places near Cubbon Park (lat 12.9763, lon 77.5929, radius_km: 1.5) to pick a stop in the same walkable neighborhood.',
      },
    ]);
    expect(energeticAllowed.issues).toEqual([]);
  });

  it("increases required travel allowance during Saturday weekend peak evening traffic and rain", () => {
    const midtown: Place = { ...cafeNearby, id: "osm:node/22", name: "Evening Cafe", lat: cubbonPark.lat + 0.0216, lon: cubbonPark.lon };
    const map = new Map([...places, [midtown.id, midtown]]);
    const rainyEvening = [{ time: "18:00", conditions: "rain", temp_c: 20, rain_chance_pct: 80 }];

    const squeezed = validatePlan(
      plan([
        { title: "Gallery", place_id: cafeNearby.id, start: "17:00", end: "18:00" },
        { title: "Dinner", place_id: midtown.id, start: "18:20", end: "19:00" },
      ]),
      { ...rules, availableMinutes: 120, places: map, weather: rainyEvening },
    );

    expect(squeezed.issues).toEqual([
      {
        severity: "error",
        message: 'Only 20 min to get from "Gallery" to "Dinner" (3.0 km, heavy traffic (rain)). Allow 25 min: start "Dinner" at 18:25 or later.',
      },
    ]);
  });
  describe("with a start point", () => {
    const home = { lat: cubbonPark.lat + 0.0216, lon: cubbonPark.lon, label: "Home" };
    const fromHome = { ...rules, origin: home };

    it("counts the trip to the first stop inside the available time", () => {
      const check = validatePlan(plan([{ title: "Park", place_id: cubbonPark.id, start: "10:00", end: "11:00" }]), fromHome);

      expect(check.total_minutes).toBe(80);
      expect(check.issues).toEqual([
        {
          severity: "error",
          message:
            'Plan spans 80 min (leave 09:40, 20 min to reach "Park", last stop ends 11:00) but the user only has 60 min. End the last stop by 10:40 (trim 20 min).',
        },
      ]);
    });

    it("accepts a plan whose first stop starts after the trip from the start time", () => {
      const check = validatePlan(plan([{ title: "Park", place_id: cubbonPark.id, start: "10:20", end: "11:00" }]), {
        ...fromHome,
        startTime: "10:00",
      });

      expect(check.issues).toEqual([]);
      expect(check.total_minutes).toBe(60);
    });

    it("rejects a first stop that starts before the user can get there", () => {
      const check = validatePlan(plan([{ title: "Park", place_id: cubbonPark.id, start: "10:05", end: "11:00" }]), {
        ...fromHome,
        startTime: "10:00",
      });

      expect(check.issues).toContainEqual({
        severity: "error",
        message: 'The user leaves around 10:00 and needs 20 min to reach "Park". Start the first stop between 10:20 and 10:50.',
      });
    });
  });
});

const PLANNER_TALK =
  /search_places|submit_plan|rank_neighborhoods|find_city|get_weather|ask_user|place_id|estimated_cost|cost_breakdown|radius_km|tradeoffs|osm:|\bthe user\b|\b(lat|lon|why|call|resubmit)\b|\d+\.\d{3,}/i;

describe("plain messages for people", () => {
  it("gives every issue a short plain line with no tool names, ids, coordinates or orders to the planner", () => {
    expect(seenIssues.length).toBeGreaterThan(30);
    expect(new Set(seenIssues.map((issue) => issue.message.slice(0, 12))).size).toBeGreaterThan(15);
    for (const issue of seenIssues) {
      expect(issue.user_message, issue.message).toMatch(/\S/);
      expect(issue.user_message.length, issue.user_message).toBeLessThanOrEqual(300);
      expect(issue.user_message, issue.user_message).not.toMatch(PLANNER_TALK);
    }
  });

  it("says what is wrong in words people use", () => {
    const over = runValidator(plan([{ place_id: cafeNearby.id, estimated_cost: 3000 }]), rules);
    expect(over.issues.map((issue) => issue.user_message)).toEqual(["This plan costs 3100, which is 1100 over your 2000 budget."]);

    const spread = runValidator(
      plan([
        { place_id: cubbonPark.id, title: "Walk", start: "10:00", end: "11:00" },
        { place_id: "far", title: "Lunch", start: "12:00", end: "13:00" },
      ]),
      { ...rules, availableMinutes: 180, places: new Map([...places, ["far", { ...cafeNearby, id: "far", name: "Far Cafe", lat: 13.1, lon: 77.7 }]]) },
    );
    const far = spread.issues.find((issue) => issue.message.includes("too spread out"));
    const tooClose = runValidator(
      plan([
        { place_id: cubbonPark.id, title: "Walk", start: "10:00", end: "11:00" },
        { place_id: cafeNearby.id, title: "Coffee", start: "11:00", end: "12:00" },
      ]),
      { ...rules, availableMinutes: 120 },
    );
    expect(tooClose.issues.find((issue) => issue.message.startsWith("Only"))?.user_message).toMatch(
      /^There's no time to get from "Walk" to "Coffee", and the trip needs about \d+ min\.$/,
    );

    const late = runValidator(plan([{ start: "11:30", end: "12:30" }]), { ...rules, startTime: "10:00" });
    expect(late.issues.map((issue) => issue.user_message)).toContain("The first stop starts at 11:30, but you wanted to start around 10:00.");

    const odd = runValidator(plan([{ title: "Tea", start: "10:03", end: "11:03" }]), rules);
    expect(odd.issues.map((issue) => issue.user_message)).toContain('"Tea" has times that aren\'t rounded (10:03 to 11:03).');

    expect(far?.user_message).toMatch(/^Cubbon Park and Far Cafe are \d+\.\d km apart, which is a long trip between stops\.$/);
  });
});

describe("toPlanCheck", () => {
  const issue = (severity: "error" | "warning"): CheckIssue => ({ severity, message: "Call search_places (lat 1.2345)", user_message: "Plain line." });

  it("shows only the plain lines and marks a plan with errors as not passed", () => {
    expect(toPlanCheck({ total_cost: 10, total_minutes: 60, issues: [{ ...issue("warning"), user_message: "Plain warning." }, issue("error")] })).toEqual({
      total_cost: 10,
      total_minutes: 60,
      passed: false,
      issues: [
        { severity: "error", message: "Plain line." },
        { severity: "warning", message: "Plain warning." },
      ],
    });
  });

  it("shows at most 20 lines, errors first, each once", () => {
    const line = (severity: "error" | "warning", text: string): CheckIssue => ({ severity, message: text, user_message: text });
    const shown = toPlanCheck({
      total_cost: 1,
      total_minutes: 1,
      issues: [
        ...Array.from({ length: 15 }, (_, i) => line("warning", `w${i}`)),
        ...Array.from({ length: 15 }, (_, i) => line("error", `e${i}`)),
        line("error", "e0"),
      ],
    });
    expect(shown.issues).toHaveLength(20);
    expect(shown.issues.slice(0, 15).every((issue) => issue.severity === "error")).toBe(true);
    expect(new Set(shown.issues.map((issue) => issue.message)).size).toBe(20);
  });

  it("shortens a long line without splitting a character", () => {
    const [shown] = toPlanCheck({ total_cost: 0, total_minutes: 0, issues: [{ severity: "error", message: "m", user_message: `${"a".repeat(298)}😀😀` }] }).issues;
    expect(Array.from(shown.message)).toHaveLength(300);
    expect(shown.message).not.toMatch(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/);
  });

  it("passes a plan with only warnings or no issues", () => {
    expect(toPlanCheck({ total_cost: 10, total_minutes: 60, issues: [issue("warning")] }).passed).toBe(true);
    expect(toPlanCheck({ total_cost: 10, total_minutes: 60, issues: [] })).toEqual({ total_cost: 10, total_minutes: 60, passed: true, issues: [] });
  });
});
