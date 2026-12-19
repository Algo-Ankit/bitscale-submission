import { describe, expect, it } from "vitest";
import { findCities } from "./cities";
import { fakeFetch } from "./fake-fetch";

const nominatimBengaluru = {
  name: "Bengaluru",
  display_name: "Bengaluru, Karnataka, India",
  addresstype: "city",
  lat: "12.9767936",
  lon: "77.5900820",
};
const photonBengaluru = {
  geometry: { coordinates: [77.590082, 12.9767936] },
  properties: { name: "Bengaluru", osm_value: "city", state: "Karnataka", country: "India" },
};
const noPhotonResults = { features: [] };

describe("findCities", () => {
  it("returns matching cities with coordinates", async () => {
    const { fetchFn, urls } = fakeFetch([nominatimBengaluru], noPhotonResults);

    const cities = await findCities("Bangalore", fetchFn);

    expect(cities).toEqual([{ name: "Bengaluru", label: "Bengaluru, Karnataka, India", lat: 12.9767936, lon: 77.590082 }]);
    expect(urls[0]).toContain("q=Bangalore");
  });

  it("ranks a real city above a same-named village (Gurugram, Haryana over a village in Uttarakhand)", async () => {
    const { fetchFn } = fakeFetch(
      [{ name: "Gurugram", display_name: "Gurugram, Sitarganj, Uttarakhand, India", addresstype: "village", lat: "28.9", lon: "79.7" }],
      {
        features: [
          {
            geometry: { coordinates: [77.0299194, 28.4646148] },
            properties: { name: "Gurugram", osm_value: "city", state: "Haryana", country: "India" },
          },
        ],
      },
    );

    const cities = await findCities("Gurugram", fetchFn);

    expect(cities.map((city) => city.label)).toEqual([
      "Gurugram, Haryana, India",
      "Gurugram, Sitarganj, Uttarakhand, India",
    ]);
  });

  it("prefers the most important of several same-named cities (Paris, France over Paris, Tennessee)", async () => {
    const paris = (label: string, importance: number, lat: string, lon: string) => ({
      name: "Paris",
      display_name: label,
      addresstype: "city",
      importance,
      lat,
      lon,
    });
    const { fetchFn } = fakeFetch(
      [
        paris("Paris, Henry County, West Tennessee, Tennessee, United States", 0.53, "36.3", "-88.3"),
        paris("Paris, Ile-de-France, Metropolitan France, France", 0.9, "48.85", "2.35"),
        paris("Paris, Lamar County, Texas, United States", 0.52, "33.66", "-95.55"),
      ],
      noPhotonResults,
    );

    const cities = await findCities("Paris", fetchFn);

    expect(cities[0].label).toBe("Paris, Ile-de-France, Metropolitan France, France");
  });

  it("lists a place found by both geocoders once", async () => {
    const { fetchFn } = fakeFetch([nominatimBengaluru], { features: [photonBengaluru] });

    expect(await findCities("Bangalore", fetchFn)).toHaveLength(1);
  });

  it("still finds the city when one geocoder is down", async () => {
    const { fetchFn } = fakeFetch(503, { features: [photonBengaluru] });

    expect(await findCities("Bangalore", fetchFn)).toEqual([
      { name: "Bengaluru", label: "Bengaluru, Karnataka, India", lat: 12.9767936, lon: 77.590082 },
    ]);
  });

  it("returns no cities when nothing matches", async () => {
    const { fetchFn } = fakeFetch([], noPhotonResults);

    expect(await findCities("Atlantis", fetchFn)).toEqual([]);
  });

  it("throws when every geocoder is down", async () => {
    const { fetchFn } = fakeFetch(503, 503);

    await expect(findCities("Bangalore", fetchFn)).rejects.toThrow("Geocoder responded 503");
  });

  it("queries Nominatim and Photon in parallel rather than waiting sequentially", async () => {
    let resolveNominatim!: (response: Response) => void;
    let photonCalledWhileNominatimPending = false;
    let nominatimSettled = false;

    const parallelFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes("nominatim.openstreetmap.org")) {
        return new Promise<Response>((resolve) => {
          resolveNominatim = (response) => {
            nominatimSettled = true;
            resolve(response);
          };
        });
      }
      photonCalledWhileNominatimPending = !nominatimSettled;
      resolveNominatim(new Response(JSON.stringify([nominatimBengaluru]), { status: 200 }));
      return new Response(JSON.stringify({ features: [photonBengaluru] }), { status: 200 });
    };

    const cities = await findCities("Bangalore", parallelFetch);

    expect(photonCalledWhileNominatimPending).toBe(true);
    expect(cities).toHaveLength(1);
  });
  it("keeps the country code so the planner can offer local transport", async () => {
    const { fetchFn } = fakeFetch([{ ...nominatimBengaluru, address: { country_code: "in" } }], noPhotonResults);

    expect((await findCities("Bangalore", fetchFn))[0].country_code).toBe("in");
  });

  it("reads the country code from Photon too", async () => {
    const { fetchFn } = fakeFetch(503, {
      features: [{ ...photonBengaluru, properties: { ...photonBengaluru.properties, countrycode: "IN" } }],
    });

    expect((await findCities("Bangalore", fetchFn))[0].country_code).toBe("in");
  });

  describe("marks the clear biggest match", () => {
    const place = (name: string, label: string, addresstype: string, importance: number, lat: string, lon: string) => ({
      name,
      display_name: label,
      addresstype,
      importance,
      lat,
      lon,
    });

    it("marks a city that outranks towns and villages of the same name", async () => {
      const { fetchFn } = fakeFetch(
        [
          place("Bengaluru", "Bengaluru, Karnataka, India", "city", 0.7, "12.97", "77.59"),
          place("Bangalore", "Bangalore, Some District, India", "village", 0.2, "20.1", "80.1"),
        ],
        noPhotonResults,
      );

      const cities = await findCities("Bangalore", fetchFn);

      expect(cities[0]).toMatchObject({ label: "Bengaluru, Karnataka, India", largest: true });
      expect(cities[1].largest).toBeUndefined();
    });

    it("marks a city far better known than others of its size", async () => {
      const { fetchFn } = fakeFetch(
        [
          place("Paris", "Paris, Tennessee, United States", "city", 0.53, "36.3", "-88.3"),
          place("Paris", "Paris, Ile-de-France, France", "city", 0.9, "48.85", "2.35"),
        ],
        noPhotonResults,
      );

      expect((await findCities("Paris", fetchFn))[0]).toMatchObject({ label: "Paris, Ile-de-France, France", largest: true });
    });

    it("marks nothing when similar cities share the name", async () => {
      const { fetchFn } = fakeFetch(
        [
          place("Springfield", "Springfield, Illinois, United States", "city", 0.6, "39.8", "-89.64"),
          place("Springfield", "Springfield, Missouri, United States", "city", 0.5, "37.21", "-93.29"),
        ],
        noPhotonResults,
      );

      expect((await findCities("Springfield", fetchFn)).some((city) => city.largest)).toBe(false);
    });

    it("marks nothing when sizes tie and importance is unknown", async () => {
      const { fetchFn } = fakeFetch(503, {
        features: [
          { geometry: { coordinates: [77.6, 12.9] }, properties: { name: "Ruby", osm_value: "town", country: "A" } },
          { geometry: { coordinates: [10.6, 50.9] }, properties: { name: "Ruby", osm_value: "town", country: "B" } },
        ],
      });

      expect((await findCities("Ruby", fetchFn)).some((city) => city.largest)).toBe(false);
    });

    it("marks nothing when the runner-up came only from Photon", async () => {
      const { fetchFn } = fakeFetch([place("Springfield", "Springfield, Illinois, United States", "city", 0.6, "39.8", "-89.64")], {
        features: [
          { geometry: { coordinates: [-93.29, 37.21] }, properties: { name: "Springfield", osm_value: "city", state: "Missouri", country: "United States" } },
        ],
      });

      expect((await findCities("Springfield", fetchFn)).some((city) => city.largest)).toBe(false);
    });

    it("does not mark a lone match", async () => {
      const { fetchFn } = fakeFetch([nominatimBengaluru], noPhotonResults);

      expect((await findCities("Bangalore", fetchFn))[0].largest).toBeUndefined();
    });
  });
});
