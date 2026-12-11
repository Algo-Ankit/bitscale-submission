import { describe, expect, it } from "vitest";
import type { Place } from "../domain";
import { clusterPlaces, extractExcludedNames, shortestPathOrder } from "./cluster-places";

function place(id: string, name: string, category: string, lat: number, lon: number, extras: Partial<Place> = {}): Place {
  return { id, name, category, lat, lon, distance_km: 1, details: {}, ...extras };
}

describe("clusterPlaces", () => {
  it("groups nearby venues via DBSCAN and ranks the pocket covering more interests first", () => {
    // Pocket A (Sector 29): park + cafe within 0.3 km, covers both "park" and "cafe"
    const p1 = place("A1", "Leisure Valley Park", "park", 28.468, 77.068, {
      address: "Sector 29",
      details: { wikidata: "Q1", opening_hours: "05:00-21:00" },
    });
    const p2 = place("A2", "Roots Cafe", "cafe", 28.469, 77.069, {
      address: "Sector 29",
      details: { cuisine: "coffee", website: "https://roots.example" },
    });
    // Pocket B (Old Gurgaon, ~5 km away): two cafes only (misses "park")
    const p3 = place("B1", "Old Town Coffee", "cafe", 28.465, 77.015, { address: "Old Gurgaon" });
    const p4 = place("B2", "Corner Brew", "cafe", 28.466, 77.016, { address: "Old Gurgaon" });

    const queries = new Map([
      ["A1", new Set(["park"])],
      ["A2", new Set(["cafe"])],
      ["B1", new Set(["cafe"])],
      ["B2", new Set(["cafe"])],
    ]);

    const ranked = clusterPlaces({ places: [p1, p2, p3, p4], placeQueries: queries, departAt: "11:00" });

    expect(ranked).toHaveLength(2);
    expect(ranked[0].rank).toBe(1);
    expect(ranked[0].label).toBe("Sector 29");
    expect(ranked[0].covered_queries.sort()).toEqual(["cafe", "park"]);
    expect(ranked[0].diameter_km).toBeLessThan(0.5);
    expect(ranked[0].hops[0]).toMatchObject({ traffic: "moderate", traffic_label: "Moderate traffic" });
    expect(ranked[1].label).toBe("Old Gurgaon");
  });

  it("computes the exact shortest non-backtracking TSP path order", () => {
    const a = place("1", "West", "cafe", 12.97, 77.58);
    const b = place("2", "Middle", "restaurant", 12.97, 77.59);
    const c = place("3", "East", "museum", 12.97, 77.6);
    const d = place("4", "Far East", "bookshop", 12.97, 77.61);

    // Deliberately shuffled zig-zag input
    const ordered = shortestPathOrder([c, a, d, b]);
    const ids = ordered.map((p) => p.id);

    expect([["1", "2", "3", "4"], ["4", "3", "2", "1"]]).toContainEqual(ids);
  });

  it("excludes previously rejected venues so anti-repetition surfaces fresh pockets", () => {
    const a1 = place("A1", "Roots Cafe", "cafe", 28.469, 77.069, { address: "Sector 29" });
    const a2 = place("A2", "Leisure Valley Park", "park", 28.468, 77.068, { address: "Sector 29" });
    const b1 = place("B1", "Third Wave Coffee", "cafe", 28.45, 77.09, { address: "Galleria" });
    const b2 = place("B2", "Aravalli Park", "park", 28.451, 77.091, { address: "Galleria" });

    const queries = new Map([
      ["A1", new Set(["cafe"])],
      ["A2", new Set(["park"])],
      ["B1", new Set(["cafe"])],
      ["B2", new Set(["park"])],
    ]);

    const ranked = clusterPlaces({
      places: [a1, a2, b1, b2],
      placeQueries: queries,
      excludeNames: ["Roots Cafe"],
    });

    expect(ranked[0].label).toBe("Galleria");
    expect(ranked.flatMap((c) => c.recommended_order).some((s) => s.name === "Roots Cafe")).toBe(false);
  });

  it("penalizes outdoor-only clusters when heavy rain is forecast", () => {
    const outdoor1 = place("O1", "North Park", "park", 12.97, 77.59, { address: "Green Belt" });
    const outdoor2 = place("O2", "South Garden", "garden", 12.971, 77.591, { address: "Green Belt" });
    const indoor1 = place("I1", "Art Gallery", "museum", 12.94, 77.59, { address: "Museum District" });
    const indoor2 = place("I2", "Book Cafe", "cafe", 12.941, 77.591, { address: "Museum District" });

    const queries = new Map([
      ["O1", new Set(["walk"])],
      ["O2", new Set(["walk"])],
      ["I1", new Set(["museum"])],
      ["I2", new Set(["museum"])],
    ]);

    const ranked = clusterPlaces({
      places: [outdoor1, outdoor2, indoor1, indoor2],
      placeQueries: queries,
      departAt: "14:00",
      weather: [{ time: "14:00", conditions: "rain", temp_c: 20, rain_chance_pct: 80 }],
    });

    expect(ranked[0].label).toBe("Museum District");
    expect(ranked[0].hops[0].traffic_label).toBe("Heavy traffic (rain)");
  });

  it("extracts excluded venue names from refinement and replacement clarifications", () => {
    expect(
      extractExcludedNames([
        { answer: "Use different places from: Roots Cafe, Leisure Valley Park." },
        { answer: 'Replace "Coffee stop" at Matteo Coffea because: too loud. Keep the rest.' },
      ]),
    ).toEqual(["Roots Cafe", "Leisure Valley Park", "Matteo Coffea"]);
  });
});
