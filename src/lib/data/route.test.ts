import { describe, expect, it } from "vitest";
import { fakeFetch } from "./fake-fetch";
import { fetchGoogleDirectionsLegs, MAX_LIVE_HOPS_PER_PLAN, walkingRoute } from "./route";

const park = { lat: 12.9763, lon: 77.5929 };
const cafe = { lat: 12.9719, lon: 77.6012 };
const bookshop = { lat: 12.968, lon: 77.606 };

describe("walkingRoute", () => {
  it("fetches OSRM foot and car routes in parallel and attaches driveMinutes", async () => {
    const { fetchFn, urls } = fakeFetch(
      {
        code: "Ok",
        routes: [
          {
            geometry: { coordinates: [[77.5929, 12.9763], [77.597, 12.974], [77.6012, 12.9719]] },
            legs: [{ distance: 1484, duration: 1190 }],
          },
        ],
      },
      {
        code: "Ok",
        routes: [{ legs: [{ distance: 1620, duration: 310 }] }],
      },
    );

    const route = await walkingRoute([park, cafe], fetchFn);

    expect(route).toEqual({
      path: [[12.9763, 77.5929], [12.974, 77.597], [12.9719, 77.6012]],
      legs: [{ km: 1.5, minutes: 20, driveMinutes: 5 }],
    });
    expect(urls[0]).toContain("routed-foot");
    expect(urls[0]).toContain("77.5929,12.9763;77.6012,12.9719");
    expect(urls[1]).toContain("routed-car");
  });

  it("falls back to km * 2.75 for driveMinutes when OSRM car routing fails", async () => {
    const { fetchFn } = fakeFetch(
      {
        code: "Ok",
        routes: [
          {
            geometry: { coordinates: [[77.5929, 12.9763], [77.6012, 12.9719]] },
            legs: [{ distance: 2000, duration: 1440 }],
          },
        ],
      },
      503,
    );

    expect(await walkingRoute([park, cafe], fetchFn)).toEqual({
      path: [[12.9763, 77.5929], [12.9719, 77.6012]],
      legs: [{ km: 2, minutes: 24, driveMinutes: 6 }],
    });
  });

  it("falls back to straight lines at walking pace when routing is unavailable", async () => {
    const { fetchFn } = fakeFetch(503, 503);

    expect(await walkingRoute([park, cafe], fetchFn)).toEqual({
      path: [[12.9763, 77.5929], [12.9719, 77.6012]],
      legs: [{ km: 1, minutes: 12, driveMinutes: 3 }],
    });
  });

  it("falls back to straight lines when routing returns an empty routes array", async () => {
    const { fetchFn } = fakeFetch({ code: "NoRoute", routes: [] }, { code: "NoRoute", routes: [] });

    expect(await walkingRoute([park, cafe], fetchFn)).toEqual({
      path: [[12.9763, 77.5929], [12.9719, 77.6012]],
      legs: [{ km: 1, minutes: 12, driveMinutes: 3 }],
    });
  });
});

describe("fetchGoogleDirectionsLegs", () => {
  it("returns null immediately without calling fetch when apiKey is missing", async () => {
    const { fetchFn, urls } = fakeFetch();

    expect(await fetchGoogleDirectionsLegs([park, cafe], 1797060600, undefined, fetchFn)).toBeNull();
    expect(urls).toHaveLength(0);
  });

  it("BUG-06: asks one hop at a time, so every hop gets live traffic", async () => {
    const { fetchFn, urls } = fakeFetch(
      { status: "OK", routes: [{ legs: [{ distance: { value: 1540 }, duration: { value: 300 }, duration_in_traffic: { value: 490 } }] }] },
      { status: "OK", routes: [{ legs: [{ distance: { value: 980 }, duration: { value: 210 }, duration_in_traffic: { value: 330 } }] }] },
    );

    const legs = await fetchGoogleDirectionsLegs([park, cafe, bookshop], 1797060600, "test-key", fetchFn);

    expect(legs).toEqual([
      { km: 1.5, durationMinutes: 5, trafficMinutes: 8 },
      { km: 1, durationMinutes: 4, trafficMinutes: 6 },
    ]);
    expect(urls).toHaveLength(2);
    for (const url of urls) {
      expect(url).toContain("mode=driving");
      expect(url).toContain("departure_time=1797060600");
      expect(url).toContain("traffic_model=best_guess");
      expect(url).not.toContain("waypoints");
    }
    expect(urls[1]).toContain("origin=12.9719%2C77.6012");
  });

  it("asks Google once per hop and departure within a plan, and stops past the plan's budget", async () => {
    const ok = { status: "OK", routes: [{ legs: [{ distance: { value: 1000 }, duration: { value: 200 }, duration_in_traffic: { value: 250 } }] }] };
    const { fetchFn, urls } = fakeFetch(ok, ok);
    const memo = new Map();
    await fetchGoogleDirectionsLegs([park, cafe, bookshop], 1797060600, "test-key", fetchFn, memo);
    const again = await fetchGoogleDirectionsLegs([park, cafe, bookshop], 1797060600, "test-key", fetchFn, memo);
    expect(urls).toHaveLength(2);
    expect(again).toHaveLength(2);

    const full = new Map(Array.from({ length: MAX_LIVE_HOPS_PER_PLAN }, (_, i) => [`k${i}`, Promise.resolve(null)]));
    const { fetchFn: unused, urls: none } = fakeFetch(ok);
    expect(await fetchGoogleDirectionsLegs([park, cafe], 1797060600, "test-key", unused, full)).toBeNull();
    expect(none).toHaveLength(0);
  });

  it("BUG-06: a hop without live traffic says so instead of claiming light traffic", async () => {
    const { fetchFn } = fakeFetch({ status: "OK", routes: [{ legs: [{ distance: { value: 1540 }, duration: { value: 300 } }] }] });
    expect(await fetchGoogleDirectionsLegs([park, cafe], 1797060600, "test-key", fetchFn)).toEqual([{ km: 1.5, durationMinutes: 5 }]);
  });

  it("returns null gracefully when Google Directions fails or returns non-OK status", async () => {
    const { fetchFn: httpErr } = fakeFetch(500);
    expect(await fetchGoogleDirectionsLegs([park, cafe], 1797060600, "test-key", httpErr)).toBeNull();

    const { fetchFn: denied } = fakeFetch({ status: "REQUEST_DENIED", routes: [] });
    expect(await fetchGoogleDirectionsLegs([park, cafe], 1797060600, "test-key", denied)).toBeNull();

    const ok = { status: "OK", routes: [{ legs: [{ distance: { value: 1000 }, duration: { value: 200 }, duration_in_traffic: { value: 250 } }] }] };
    const { fetchFn: oneFails } = fakeFetch(ok, 500);
    expect(await fetchGoogleDirectionsLegs([park, cafe, bookshop], 1797060600, "test-key", oneFails)).toBeNull();
  });
});
