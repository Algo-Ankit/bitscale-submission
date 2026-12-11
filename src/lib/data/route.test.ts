import { describe, expect, it } from "vitest";
import { fakeFetch } from "./fake-fetch";
import { walkingRoute } from "./route";

const park = { lat: 12.9763, lon: 77.5929 };
const cafe = { lat: 12.9719, lon: 77.6012 };

describe("walkingRoute", () => {
  it("returns the street path and the walking distance and time of each leg", async () => {
    const { fetchFn, urls } = fakeFetch({
      code: "Ok",
      routes: [
        {
          geometry: { coordinates: [[77.5929, 12.9763], [77.597, 12.974], [77.6012, 12.9719]] },
          legs: [{ distance: 1484, duration: 1190 }],
        },
      ],
    });

    const route = await walkingRoute([park, cafe], fetchFn);

    expect(route).toEqual({
      path: [[12.9763, 77.5929], [12.974, 77.597], [12.9719, 77.6012]],
      legs: [{ km: 1.5, minutes: 20 }],
    });
    expect(urls[0]).toContain("77.5929,12.9763;77.6012,12.9719");
  });

  it("falls back to straight lines at walking pace when routing is unavailable", async () => {
    const { fetchFn } = fakeFetch(503);

    expect(await walkingRoute([park, cafe], fetchFn)).toEqual({
      path: [[12.9763, 77.5929], [12.9719, 77.6012]],
      legs: [{ km: 1, minutes: 12 }],
    });
  });

  it("falls back to straight lines when routing returns an empty routes array", async () => {
    const { fetchFn } = fakeFetch({ code: "NoRoute", routes: [] });

    expect(await walkingRoute([park, cafe], fetchFn)).toEqual({
      path: [[12.9763, 77.5929], [12.9719, 77.6012]],
      legs: [{ km: 1, minutes: 12 }],
    });
  });
});
