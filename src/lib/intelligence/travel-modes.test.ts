import { describe, expect, it } from "vitest";
import { travelOptions } from "./travel-modes";

const minutesByMode = (result: ReturnType<typeof travelOptions>) =>
  Object.fromEntries(result.options.map((option) => [option.mode, option.minutes]));

describe("travelOptions", () => {
  it("offers walk, bike taxi, auto and cab in India, with weekend traffic", () => {
    const result = travelOptions({ day: "Sa", km: 3, departAt: "12:00", countryCode: "in" });

    expect(result.options.map((option) => option.label)).toEqual(["Walk", "Bike taxi", "Auto", "Cab"]);
    expect(minutesByMode(result)).toEqual({ walk: 36, bike_taxi: 13, auto: 17, cab: 15 });
    expect(result.traffic).toEqual({ level: "moderate", label: "Moderate traffic" });
  });

  it("offers only walk and cab where autos and bike taxis are not common", () => {
    const result = travelOptions({ day: "Sa", km: 3, departAt: "12:00", countryCode: "fr" });

    expect(result.options.map((option) => option.mode)).toEqual(["walk", "cab"]);
  });

  it("offers only walk and cab when the country is unknown", () => {
    expect(travelOptions({ day: "Sa", km: 3, departAt: "12:00" }).options.map((option) => option.mode)).toEqual(["walk", "cab"]);
  });

  it("lets a bike taxi gain most over a cab in heavy evening traffic", () => {
    const result = minutesByMode(travelOptions({ day: "Sa", km: 4, departAt: "18:00", countryCode: "in" }));

    expect(result.bike_taxi).toBeLessThan(result.cab - 3);
    expect(result.auto).toBeGreaterThan(result.cab);
  });

  it("drops the bike taxi when rain is likely", () => {
    const result = travelOptions({ day: "Sa", km: 3, departAt: "12:00", rainChancePct: 70, countryCode: "in" });

    expect(result.options.map((option) => option.mode)).toEqual(["walk", "auto", "cab"]);
    expect(result.traffic.label).toBe("Heavy traffic (rain)");
  });

  it("uses routed walking and driving minutes when known", () => {
    const result = minutesByMode(
      travelOptions({ day: "Sa", km: 2, walkMinutes: 27, baseDriveMinutes: 8, departAt: "09:00", countryCode: "fr" }),
    );

    expect(result).toEqual({ walk: 27, cab: 12 });
  });
  it("uses a live traffic ratio in place of the traffic model", () => {
    const result = travelOptions({ day: "Sa", km: 5, baseDriveMinutes: 10, liveTrafficRatio: 1.5, departAt: "09:00", countryCode: "fr" });

    expect(minutesByMode(result)).toEqual({ walk: 60, cab: 19 });
    expect(result.traffic).toEqual({ level: "heavy", label: "Heavy traffic (live)" });
  });
});
