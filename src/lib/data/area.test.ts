import { describe, expect, it } from "vitest";
import { describeLocation, findArea } from "./area";
import { fakeFetch } from "./fake-fetch";

const sector57 = {
  name: "Sector 57",
  display_name: "Sector 57, Samaspur, Gurgaon, Haryana, India",
  address: { country_code: "in" },
  lat: "28.4232478",
  lon: "77.0804487",
};

describe("findArea", () => {
  it("finds a locality inside the city", async () => {
    const { fetchFn, urls } = fakeFetch([sector57]);

    expect(await findArea("Sector 57", "Gurgaon", fetchFn)).toEqual({
      label: "Sector 57, Samaspur, Gurgaon",
      lat: 28.4232478,
      lon: 77.0804487,
      country_code: "in",
    });
    expect(new URL(urls[0]).searchParams.get("q")).toBe("Sector 57, Gurgaon");
  });

  it("does not repeat the city when the user already typed it", async () => {
    const { fetchFn, urls } = fakeFetch([sector57]);

    await findArea("Sector 57, Gurgaon", "Gurgaon", fetchFn);

    expect(new URL(urls[0]).searchParams.get("q")).toBe("Sector 57, Gurgaon");
  });

  it("falls back to Photon when Nominatim finds nothing", async () => {
    const { fetchFn } = fakeFetch([], {
      features: [
        {
          geometry: { coordinates: [2.3622, 48.8592] },
          properties: { name: "Le Marais", city: "Paris", country: "France", countrycode: "FR" },
        },
      ],
    });

    expect(await findArea("Le Marais", "Paris", fetchFn)).toEqual({
      label: "Le Marais, Paris, France",
      lat: 48.8592,
      lon: 2.3622,
      country_code: "fr",
    });
  });

  it("returns undefined when neither geocoder knows the place", async () => {
    const { fetchFn } = fakeFetch([], { features: [] });

    expect(await findArea("Nowhere Lane", "Paris", fetchFn)).toBeUndefined();
  });
});

describe("describeLocation", () => {
  const point = { lat: 28.4232, lon: 77.0804 };

  it("names the neighbourhood around a device location and its country", async () => {
    const { fetchFn, urls } = fakeFetch(sector57);

    expect(await describeLocation(point, fetchFn)).toEqual({ ...point, label: "near Sector 57, Samaspur", country_code: "in" });
    expect(urls[0]).toContain("/reverse?");
  });

  it("still returns the location when the reverse lookup fails", async () => {
    const { fetchFn } = fakeFetch(503);

    expect(await describeLocation(point, fetchFn)).toEqual({ ...point, label: "your current location" });
  });
});
