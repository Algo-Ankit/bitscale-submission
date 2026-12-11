import { describe, expect, it } from "vitest";
import { fakeFetch } from "./fake-fetch";
import { searchNearbyFirst, searchPlaces } from "./places";

const center = { lat: 12.9768, lon: 77.5901 };

const nominatimResults = [
  {
    osm_type: "node",
    osm_id: 11,
    name: "Far Veg Kitchen",
    type: "restaurant",
    lat: "13.0100",
    lon: "77.5901",
    extratags: { "diet:vegetarian": "only", cuisine: "regional", wheelchair: "yes" },
  },
  { osm_type: "way", osm_id: 22, name: "", type: "park", lat: "12.9770", lon: "77.5900", extratags: null },
  { osm_type: "node", osm_id: 33, name: "Near Veg Cafe", type: "cafe", lat: "12.9800", lon: "77.5901", extratags: null },
];

const photonResults = {
  features: [
    {
      properties: { osm_type: "W", osm_id: 44, osm_value: "park", name: "Cubbon Park" },
      geometry: { coordinates: [77.5929, 12.9763] },
    },
  ],
};

describe("searchPlaces", () => {
  it("returns named places nearest first, with useful OSM details", async () => {
    const { fetchFn, urls } = fakeFetch(nominatimResults);

    const places = await searchPlaces({ query: "vegetarian restaurant", near: center }, fetchFn);

    expect(places.map((p) => [p.id, p.name, p.category])).toEqual([
      ["N33", "Near Veg Cafe", "cafe"],
      ["N11", "Far Veg Kitchen", "restaurant"],
    ]);
    expect(places[1].details).toEqual({ "diet:vegetarian": "only", cuisine: "regional", wheelchair: "yes" });
    expect(places[0].distance_km).toBeCloseTo(0.36, 1);
    expect(urls[0]).toContain("q=vegetarian+restaurant");
  });

  it("preserves image, menu, fee, description and wikipedia details while dropping unrelated tags", async () => {
    const { fetchFn, urls } = fakeFetch([
      {
        osm_type: "node",
        osm_id: 77,
        name: "MTR",
        type: "restaurant",
        lat: "12.9552",
        lon: "77.5855",
        address: {
          leisure: "Leisure Valley Park",
          suburb: "Sector 29",
          neighbourhood: "Sector 29",
          road: "Main Road",
        },
        extratags: {
          image: "https://example.com/mtr.jpg",
          wikipedia: "en:Mavalli_Tiffin_Room",
          description: "Historic South Indian tiffin room",
          fee: "no",
          charge: "0 INR",
          menu: "https://mtr.example/menu",
          "website:menu": "https://mtr.example/full-menu.pdf",
          "addr:postcode": "560027",
        },
      },
    ]);

    const places = await searchPlaces({ query: "restaurant", near: center }, fetchFn);

    expect(urls[0]).toContain("addressdetails=1");
    expect(places[0].address).toBe("Leisure Valley Park, Sector 29");
    expect(places[0].details).toEqual({
      image: "https://example.com/mtr.jpg",
      wikipedia: "en:Mavalli_Tiffin_Room",
      description: "Historic South Indian tiffin room",
      fee: "no",
      charge: "0 INR",
      menu: "https://mtr.example/menu",
      "website:menu": "https://mtr.example/full-menu.pdf",
    });
  });

  it("extracts street and district into address when falling back to Photon", async () => {
    const { fetchFn } = fakeFetch([], {
      features: [
        {
          properties: { osm_type: "N", osm_id: 88, osm_value: "cafe", name: "Roots", street: "Leisure Valley Rd", district: "Sector 29" },
          geometry: { coordinates: [77.0671, 28.4682] },
        },
      ],
    });

    const places = await searchPlaces({ query: "cafe", near: { lat: 28.4682, lon: 77.0671 } }, fetchFn);

    expect(places[0].address).toBe("Leisure Valley Rd, Sector 29");
  });

  it("scales and clamps search radiusKm accurately by latitude in Nominatim viewbox", async () => {
    const highLat = { lat: 60, lon: 10 };
    const { fetchFn, urls } = fakeFetch(nominatimResults, nominatimResults, nominatimResults);

    await searchPlaces({ query: "cafe", near: highLat, radiusKm: 1.5 }, fetchFn);
    await searchPlaces({ query: "cafe", near: highLat, radiusKm: 0.1 }, fetchFn);
    await searchPlaces({ query: "cafe", near: highLat, radiusKm: 50 }, fetchFn);

    const parseBox = (url: string) => new URL(url).searchParams.get("viewbox")!.split(",").map(Number);

    const [l1, t1, r1, b1] = parseBox(urls[0]);
    expect((t1 - b1) / 2).toBeCloseTo(1.5 / 111, 5);
    expect((r1 - l1) / 2).toBeCloseTo(1.5 / (111 * Math.cos((60 * Math.PI) / 180)), 5);

    const [, tMin, , bMin] = parseBox(urls[1]);
    expect((tMin - bMin) / 2).toBeCloseTo(0.5 / 111, 5);

    const [, tMax, , bMax] = parseBox(urls[2]);
    expect((tMax - bMax) / 2).toBeCloseTo(10 / 111, 5);
  });

  it("leaves out places a visitor cannot walk into, such as schools", async () => {
    const { fetchFn } = fakeFetch([
      { osm_type: "node", osm_id: 55, name: "Nathaniel School of Music", type: "school", lat: "12.9770", lon: "77.5901", extratags: null },
      { osm_type: "node", osm_id: 66, name: "Blue Note Hall", type: "music_venue", lat: "12.9780", lon: "77.5901", extratags: null },
    ]);

    const places = await searchPlaces({ query: "music", near: center }, fetchFn);

    expect(places.map((p) => p.name)).toEqual(["Blue Note Hall"]);
  });

  it("falls back to Photon when Nominatim is unavailable", async () => {
    const { fetchFn, urls } = fakeFetch(429, photonResults);

    const places = await searchPlaces({ query: "park", near: center }, fetchFn);

    expect(places.map((p) => [p.id, p.name, p.category])).toEqual([["W44", "Cubbon Park", "park"]]);
    expect(urls[1]).toContain("photon.komoot.io");
  });

  it("tries Photon when Nominatim finds nothing", async () => {
    const { fetchFn } = fakeFetch([], photonResults);

    const places = await searchPlaces({ query: "park", near: center }, fetchFn);

    expect(places.map((p) => p.name)).toEqual(["Cubbon Park"]);
  });

  it("returns no places when every source finds nothing", async () => {
    const { fetchFn } = fakeFetch([], { features: [] });

    expect(await searchPlaces({ query: "ice rink", near: center }, fetchFn)).toEqual([]);
  });

  it("filters out roads, residential buildings, utilities, and generic stub names", async () => {
    const { fetchFn } = fakeFetch([
      { osm_type: "way", osm_id: 101, name: "New Colony Road", category: "highway", type: "residential", lat: "12.9769", lon: "77.5901", extratags: null },
      { osm_type: "way", osm_id: 102, name: "Green Tower", category: "building", type: "apartments", lat: "12.9770", lon: "77.5901", extratags: null },
      { osm_type: "node", osm_id: 103, name: "HDFC Bank", category: "amenity", type: "bank", lat: "12.9771", lon: "77.5901", extratags: null },
      { osm_type: "node", osm_id: 104, name: "City Hospital", category: "amenity", type: "hospital", lat: "12.9772", lon: "77.5901", extratags: null },
      { osm_type: "node", osm_id: 105, name: "Sector 29 Parking", category: "amenity", type: "parking", lat: "12.9773", lon: "77.5901", extratags: null },
      { osm_type: "node", osm_id: 106, name: "Park", category: "leisure", type: "park", lat: "12.9774", lon: "77.5901", extratags: null },
      { osm_type: "node", osm_id: 107, name: "1234", category: "amenity", type: "cafe", lat: "12.9775", lon: "77.5901", extratags: null },
      { osm_type: "node", osm_id: 108, name: "AB", category: "amenity", type: "cafe", lat: "12.9776", lon: "77.5901", extratags: null },
      { osm_type: "node", osm_id: 109, name: "Third Wave Coffee", category: "amenity", type: "cafe", lat: "12.9790", lon: "77.5901", extratags: { opening_hours: "08:00-22:00" } },
    ]);

    const places = await searchPlaces({ query: "cafe", near: center }, fetchFn);

    expect(places.map((p) => p.name)).toEqual(["Third Wave Coffee"]);
  });

  it("filters out non-visitor Photon osm_key results", async () => {
    const { fetchFn } = fakeFetch([], {
      features: [
        {
          properties: { osm_type: "W", osm_id: 201, osm_key: "highway", osm_value: "residential", name: "Sector 29 Lane" },
          geometry: { coordinates: [77.5902, 12.9769] },
        },
        {
          properties: { osm_type: "N", osm_id: 202, osm_key: "amenity", osm_value: "cafe", name: "Roots Cafe" },
          geometry: { coordinates: [77.591, 12.977] },
        },
      ],
    });

    const places = await searchPlaces({ query: "cafe", near: center }, fetchFn);

    expect(places.map((p) => p.name)).toEqual(["Roots Cafe"]);
  });

  it("ranks prominent well-tagged venues above closer untagged stubs while preserving accurate distance_km", async () => {
    const { fetchFn } = fakeFetch([
      {
        osm_type: "node",
        osm_id: 301,
        name: "Untagged Corner Cafe",
        category: "amenity",
        type: "cafe",
        importance: 0.0001,
        lat: "12.9795",
        lon: "77.5901",
        extratags: null,
      },
      {
        osm_type: "way",
        osm_id: 302,
        name: "Indian Coffee House",
        category: "amenity",
        type: "cafe",
        importance: 0.25,
        lat: "12.9880",
        lon: "77.5901",
        extratags: {
          wikidata: "Q12345",
          website: "https://ich.example",
          opening_hours: "08:00-21:00",
          cuisine: "coffee_shop",
        },
      },
    ]);

    const places = await searchPlaces({ query: "cafe", near: center }, fetchFn);

    expect(places.map((p) => p.name)).toEqual(["Indian Coffee House", "Untagged Corner Cafe"]);
    expect(places[0].distance_km).toBeGreaterThan(places[1].distance_km);
  });

  it("throws when every place source fails", async () => {
    const { fetchFn } = fakeFetch(503, 503);

    await expect(searchPlaces({ query: "park", near: center }, fetchFn)).rejects.toThrow("Place search unavailable");
  });
  it("keeps a venue's footprint and ranks a big park above a nearer pocket park", async () => {
    const near = { lat: 28.4646, lon: 77.03 };
    const { fetchFn } = fakeFetch([
      {
        osm_type: "way",
        osm_id: 1,
        name: "Pocket Park",
        type: "park",
        lat: "28.4700",
        lon: "77.0300",
        boundingbox: ["28.4698", "28.4702", "77.0298", "77.0302"],
        extratags: null,
      },
      {
        osm_type: "way",
        osm_id: 2,
        name: "Leisure Valley Park",
        type: "park",
        lat: "28.4689",
        lon: "77.0664",
        boundingbox: ["28.4670", "28.4714", "77.0630", "77.0692"],
        extratags: null,
      },
      {
        osm_type: "node",
        osm_id: 3,
        name: "Roots",
        type: "cafe",
        lat: "28.4695",
        lon: "77.0683",
        boundingbox: ["28.46944", "28.46954", "77.06826", "77.06836"],
        extratags: null,
      },
    ]);

    const places = await searchPlaces({ query: "park", near }, fetchFn);
    const byName = Object.fromEntries(places.map((place) => [place.name, place]));

    expect(places[0].name).toBe("Leisure Valley Park");
    expect(byName["Leisure Valley Park"].bounds).toEqual({ south: 28.467, north: 28.4714, west: 77.063, east: 77.0692 });
    expect(byName.Roots.bounds).toBeUndefined();
  });
});

describe("searchNearbyFirst", () => {
  const venue = (id: number, name: string, lat: string) => ({ osm_type: "node", osm_id: id, name, type: "cafe", lat, lon: "77.5901", extratags: null });
  const viewboxHalfKm = (url: string) => {
    const [, top, , bottom] = new URL(url).searchParams.get("viewbox")!.split(",").map(Number);
    return ((top - bottom) / 2) * 111;
  };

  it("keeps the close search when it finds enough venues", async () => {
    const close = [venue(1, "Alpha Cafe", "12.977"), venue(2, "Beta Cafe", "12.978"), venue(3, "Gamma Cafe", "12.979")];
    const { fetchFn, urls } = fakeFetch(close);

    const places = await searchNearbyFirst({ query: "cafe", near: center, radiusKm: 6 }, fetchFn);

    expect(places).toHaveLength(3);
    expect(urls).toHaveLength(1);
    expect(viewboxHalfKm(urls[0])).toBeCloseTo(2, 5);
  });

  it("widens to the requested radius when the close search is sparse", async () => {
    const { fetchFn, urls } = fakeFetch([venue(1, "Alpha Cafe", "12.977")], nominatimResults);

    await searchNearbyFirst({ query: "cafe", near: center, radiusKm: 6 }, fetchFn);

    expect(urls.map(viewboxHalfKm).map((km) => Math.round(km))).toEqual([2, 6]);
  });

  it("searches once when the requested radius is already small", async () => {
    const { fetchFn, urls } = fakeFetch(nominatimResults);

    await searchNearbyFirst({ query: "cafe", near: center, radiusKm: 1.5 }, fetchFn);

    expect(urls).toHaveLength(1);
  });
});
