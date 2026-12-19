import { describe, expect, it } from "vitest";
import { requestSummary } from "./request-summary";

const BASE = { city: "Bangalore", available_time: "4 hours", people: 1, budget: 2000, mood: "" };

describe("requestSummary", () => {
  it("names the place, day, length, party and budget", () => {
    expect(requestSummary({ ...BASE, date: "2026-12-20", people: 4, mood: " tired but curious " })).toEqual({
      place: "Bangalore",
      when: "Sun 20 Dec · 4 hours",
      party: "4 people",
      spend: "₹2,000 per person",
      mood: "tired but curious",
    });
  });

  it("says just you for one person and leaves out an empty mood", () => {
    const summary = requestSummary(BASE);
    expect(summary.party).toBe("Just you");
    expect(summary.mood).toBeUndefined();
    expect(summary.when).toBe("4 hours");
  });

  it("says when the day starts if a start time was asked for", () => {
    expect(requestSummary({ ...BASE, date: "2026-12-20", start_time: "19:30" }).when).toBe(
      "Sun 20 Dec · 4 hours from 7:30 PM",
    );
  });

  it("uses plain numbers outside India", () => {
    expect(requestSummary({ ...BASE, city: "Paris", budget: 40 }).spend).toBe("40 per person");
  });
});
