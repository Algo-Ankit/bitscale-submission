import { describe, expect, it } from "vitest";
import { findCities } from "./cities";
import { fakeFetch } from "./fake-fetch";

describe("findCities", () => {
  it("returns matching cities with coordinates", async () => {
    const { fetchFn, urls } = fakeFetch([
      { name: "Bengaluru", display_name: "Bengaluru, Karnataka, India", lat: "12.9767936", lon: "77.5900820" },
    ]);

    const cities = await findCities("Bangalore", fetchFn);

    expect(cities).toEqual([{ name: "Bengaluru", label: "Bengaluru, Karnataka, India", lat: 12.9767936, lon: 77.590082 }]);
    expect(urls[0]).toContain("q=Bangalore");
  });

  it("returns no cities when nothing matches", async () => {
    const { fetchFn } = fakeFetch([]);

    expect(await findCities("Atlantis", fetchFn)).toEqual([]);
  });

  it("throws when the geocoder is down", async () => {
    const { fetchFn } = fakeFetch(503);

    await expect(findCities("Bangalore", fetchFn)).rejects.toThrow("Geocoder responded 503");
  });
});
