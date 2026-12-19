import { compressToEncodedURIComponent, decompressFromEncodedURIComponent } from "lz-string";
import { describe, expect, it } from "vitest";
import type { AgentEvent } from "./agent/events";
import type { Place } from "./domain";
import { dayLabel, decodeShare, encodeShare, MAX_SHARE_LENGTH, shareMessage, sharedResult, whatsappLink } from "./share";
import { clockMinutes } from "./time";

type PlanEvent = Extract<AgentEvent, { type: "plan" }>;

const park: Place = {
  id: "osm:way/1",
  name: "Cubbon Park",
  category: "park",
  lat: 12.9763,
  lon: 77.5929,
  distance_km: 1,
  bounds: { south: 1, north: 2, west: 3, east: 4 },
  details: { opening_hours: "06:00-18:00" },
};
const unused: Place = { ...park, id: "osm:node/9", name: "Not on the plan" };

const result: PlanEvent = {
  type: "plan",
  plan: {
    headline: "Slow greens and filter coffee",
    summary: "An easy morning.",
    stops: [
      {
        place_id: park.id,
        title: "Walk in Cubbon Park",
        start: "10:00",
        end: "11:00",
        estimated_cost: 0,
        cost_breakdown: [],
        must_try: [],
        why: "You said tired, so it is flat and shady.",
      },
    ],
    travel_cost: 60,
    tradeoffs: [],
    backup_plan: "The library next door if it rains.",
  },
  check: { total_cost: 60, total_minutes: 60, passed: true, issues: [] },
  places: { [park.id]: park, [unused.id]: unused },
};

describe("share links", () => {
  it("round-trips a plan with its group size", () => {
    const encoded = encodeShare({ result, budget: 500, people: 3, city: "Bangalore" });
    const shared = decodeShare(encoded);
    expect(shared?.people).toBe(3);
    expect(shared?.budget).toBe(500);
    expect(shared?.plan.headline).toBe(result.plan.headline);
    expect(sharedResult(shared!).plan.stops[0].title).toBe("Walk in Cubbon Park");
  });

  it("keeps only the places the plan stops at, without map bounds", () => {
    const shared = decodeShare(encodeShare({ result, budget: 500, people: 1 }));
    expect(Object.keys(shared!.places)).toEqual([park.id]);
    expect(shared!.places[park.id]).not.toHaveProperty("bounds");
  });

  it("rejects a cut or tampered link", () => {
    const encoded = encodeShare({ result, budget: 500, people: 1 })!;
    expect(decodeShare(encoded.slice(0, encoded.length / 2))).toBeUndefined();
    expect(decodeShare("not-a-plan")).toBeUndefined();
    expect(decodeShare(undefined)).toBeUndefined();
    const badPeople = compressToEncodedURIComponent(JSON.stringify({ ...JSON.parse("{}"), v: 1, budget: 1, people: 99 }));
    expect(decodeShare(badPeople)).toBeUndefined();
  });

  it("refuses to make a link too long for chat apps", () => {
    let seed = 7;
    const noise = Array.from({ length: MAX_SHARE_LENGTH * 2 }, () => {
      seed = (seed * 48271) % 2147483647;
      return String.fromCharCode(97 + (seed % 26));
    }).join("");
    const huge: PlanEvent = { ...result, plan: { ...result.plan, summary: noise } };
    expect(encodeShare({ result: huge, budget: 500, people: 1 })).toBeUndefined();
  });

  it("builds a WhatsApp message with the headline and link", () => {
    expect(whatsappLink("Slow greens", "https://example.com/p?d=abc")).toBe(
      "https://wa.me/?text=Slow%20greens%0Ahttps%3A%2F%2Fexample.com%2Fp%3Fd%3Dabc",
    );
  });

  it("says the day, the group and the cost each in the message", () => {
    expect(shareMessage({ headline: "Slow greens", perPerson: 1200, people: 4, countryCode: "in", date: "2026-12-12" })).toBe(
      "Slow greens\nSat 12 Dec plan for 4: ₹1,200 each",
    );
    expect(shareMessage({ headline: "Slow greens", perPerson: 500, people: 1, countryCode: "in" })).toBe(
      "Slow greens\nDay plan: ₹500",
    );
  });

  it("carries the planned day in the link and still opens links made before it", () => {
    const dated: PlanEvent = { ...result, date: "2026-12-21" };
    expect(decodeShare(encodeShare({ result: dated, budget: 500, people: 1 }))?.date).toBe("2026-12-21");
    expect(sharedResult(decodeShare(encodeShare({ result: dated, budget: 500, people: 1 }))!).date).toBe("2026-12-21");
    const old = compressToEncodedURIComponent(JSON.stringify({ ...JSON.parse(decompressFromEncodedURIComponent(encodeShare({ result, budget: 500, people: 1 })!)!), date: undefined }));
    expect(decodeShare(old)?.date).toBeUndefined();
    expect(decodeShare(old)?.plan.headline).toBe(result.plan.headline);
  });

  it("opens a link whose day is not a calendar date, without the day", () => {
    const bad = compressToEncodedURIComponent(JSON.stringify({ ...JSON.parse(decompressFromEncodedURIComponent(encodeShare({ result, budget: 500, people: 1 })!)!), date: "2026-02-30" }));
    expect(decodeShare(bad)?.plan.headline).toBe(result.plan.headline);
    expect(decodeShare(bad)?.date).toBeUndefined();
  });

  it("never throws on an impossible date from an untrusted link", () => {
    expect(() => dayLabel("2026-99-99")).not.toThrow();
    expect(dayLabel("2026-99-99")).toBeUndefined();
  });

  it("never puts the sender's start point in the link", () => {
    const withStart: PlanEvent = { ...result, start: { label: "Home", lat: 12.97, lon: 77.59, country_code: "in" } };
    const shared = decodeShare(encodeShare({ result: withStart, budget: 500, people: 1 }));
    expect(shared).not.toHaveProperty("start");
    expect(sharedResult(shared!).start).toBeUndefined();
    expect(shared!.country_code).toBe("in");
  });

  it("drops place details a viewer could be misled by", () => {
    const risky: PlanEvent = {
      ...result,
      places: {
        [park.id]: {
          ...park,
          details: { opening_hours: "06:00-18:00", website: "https://evil.example", image: "https://evil.example/a.jpg" },
        },
      },
    };
    const shared = decodeShare(encodeShare({ result: risky, budget: 500, people: 1 }));
    expect(shared!.places[park.id].details).toEqual({ opening_hours: "06:00-18:00" });
  });

  it("refuses a short link that unpacks into something huge", () => {
    const bomb = compressToEncodedURIComponent(JSON.stringify({ v: 1, pad: "a".repeat(200_000) }));
    expect(bomb.length).toBeLessThan(MAX_SHARE_LENGTH);
    expect(decodeShare(bomb)).toBeUndefined();
  });

  it("BUG-09: keeps whether a plan failed, but never carries note text in the link", () => {
    const failed: PlanEvent = {
      ...result,
      check: { ...result.check, passed: false, issues: [{ severity: "error", message: "Cubbon Park is closed then." }] },
    };
    const encoded = encodeShare({ result: failed, budget: 500, people: 1 }) ?? "";
    expect(decompressFromEncodedURIComponent(encoded)).not.toContain("closed then");
    expect(decodeShare(encoded)?.check).toMatchObject({ passed: false, issues: [] });
  });

  it("BUG-09: works out the total and length from the stops, never from the link", () => {
    const crafted = compressToEncodedURIComponent(
      JSON.stringify({
        v: 2,
        budget: 500,
        plan: result.plan,
        places: {},
        check: { total_cost: 1, total_minutes: 1, passed: true, issues: [{ severity: "warning", message: "Call 99999 to book" }] },
      }),
    );
    const shared = decodeShare(crafted);
    const stopsCost = result.plan.stops.reduce((sum, stop) => sum + stop.estimated_cost, result.plan.travel_cost);
    expect(shared?.check.total_cost).toBe(stopsCost);
    expect(shared?.check.total_minutes).toBe(clockMinutes(result.plan.stops.at(-1)!.end) - clockMinutes(result.plan.stops[0].start));
    expect(shared?.check.issues).toEqual([]);
  });

  it("BUG-09: keeps the sender's trip to the first stop in the length, within reason", () => {
    const span = clockMinutes(result.plan.stops.at(-1)!.end) - clockMinutes(result.plan.stops[0].start);
    const sent = { ...result, check: { ...result.check, total_minutes: span + 25 } };
    expect(decodeShare(encodeShare({ result: sent, budget: 500, people: 1 }))?.check.total_minutes).toBe(span + 25);
    const crafted = { ...result, check: { ...result.check, total_minutes: 99999 } };
    expect(decodeShare(encodeShare({ result: crafted, budget: 500, people: 1 }))?.check.total_minutes).toBe(span + 180);
  });

  it("BUG-09: refuses a link whose costs add up past any number", () => {
    const stop = { ...result.plan.stops[0], estimated_cost: 1e308, cost_breakdown: [] };
    const crafted = compressToEncodedURIComponent(
      JSON.stringify({ v: 2, budget: 500, plan: { ...result.plan, stops: [stop, stop] }, places: {}, check: { total_cost: 1, total_minutes: 1, passed: true, issues: [] } }),
    );
    expect(decodeShare(crafted)).toBeUndefined();
  });

  it("still opens an old link but drops its planner notes, keeping whether it failed", () => {
    const oldLink = (severity: "error" | "warning") =>
      compressToEncodedURIComponent(
        JSON.stringify({
          v: 1,
          budget: 500,
          people: 1,
          plan: result.plan,
          check: { total_cost: 60, total_minutes: 60, issues: [{ severity, message: "Call search_places near X (lat 12.9763, lon 77.5929)" }] },
          places: {},
        }),
      );
    expect(decodeShare(oldLink("error"))?.check).toEqual({ total_cost: 60, total_minutes: 60, passed: false, issues: [] });
    expect(decodeShare(oldLink("warning"))?.check).toEqual({ total_cost: 60, total_minutes: 60, passed: true, issues: [] });
  });

  it("makes a link that opens even for a plan with many problems", () => {
    const issues = Array.from({ length: 30 }, (_, i) => ({ severity: "error" as const, message: `Problem ${i}` }));
    const encoded = encodeShare({ result: { ...result, check: { ...result.check, passed: false, issues } }, budget: 500, people: 1 });
    expect(encoded).toBeDefined();
    expect(decodeShare(encoded)?.check.passed).toBe(false);
  });

  it("never hides the banner when a shared link lists errors", () => {
    const encoded = compressToEncodedURIComponent(
      JSON.stringify({ v: 2, budget: 500, plan: result.plan, places: {}, check: { total_cost: 1, total_minutes: 1, passed: true, issues: [{ severity: "error", message: "x" }] } }),
    );
    expect(decodeShare(encoded)?.check.passed).toBe(false);
  });


  it("refuses a new link with no pass flag", () => {
    const missing = compressToEncodedURIComponent(
      JSON.stringify({ v: 2, budget: 500, people: 1, plan: result.plan, check: { total_cost: 60, total_minutes: 60, issues: [] } }),
    );
    expect(decodeShare(missing)).toBeUndefined();
  });
});

describe("share links that unpack into too much", () => {
  it("are refused without unpacking them in full", () => {
    const bomb = compressToEncodedURIComponent(`{"v":1,"x":"${"a".repeat(1_000_000)}"}`);
    expect(bomb.length).toBeLessThan(MAX_SHARE_LENGTH);
    const started = performance.now();
    expect(decodeShare(bomb)).toBeUndefined();
    expect(performance.now() - started).toBeLessThan(1000);
  });
});
