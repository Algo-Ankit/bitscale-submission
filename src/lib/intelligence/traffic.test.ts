import { describe, expect, it } from "vitest";
import { estimateRideTraffic } from "./traffic";

describe("estimateRideTraffic", () => {
  it("applies light traffic before 10:30 and from 21:30 onward", () => {
    expect(estimateRideTraffic({ km: 2, departAt: "09:30" })).toEqual({
      minutes: 10,
      level: "light",
      label: "Light traffic",
    });
    expect(estimateRideTraffic({ km: 2, departAt: "21:30" })).toEqual({
      minutes: 10,
      level: "light",
      label: "Light traffic",
    });
  });

  it("applies moderate traffic between 10:30 and 16:30", () => {
    expect(estimateRideTraffic({ km: 2, departAt: "10:30" })).toEqual({
      minutes: 11,
      level: "moderate",
      label: "Moderate traffic",
    });
    expect(estimateRideTraffic({ km: 2, departAt: "16:25" })).toEqual({
      minutes: 11,
      level: "moderate",
      label: "Moderate traffic",
    });
  });

  it("applies heavy Saturday evening traffic between 16:30 and 21:30", () => {
    expect(estimateRideTraffic({ km: 2, departAt: "18:00" })).toEqual({
      minutes: 13,
      level: "heavy",
      label: "Heavy traffic",
    });
  });

  it("adds rain penalty and upgrades traffic level when rain >= 60%", () => {
    expect(estimateRideTraffic({ km: 2, departAt: "09:30", rainChancePct: 60 })).toEqual({
      minutes: 11,
      level: "moderate",
      label: "Moderate traffic (rain)",
    });
    expect(estimateRideTraffic({ km: 2, departAt: "13:00", rainChancePct: 75 })).toEqual({
      minutes: 13,
      level: "heavy",
      label: "Heavy traffic (rain)",
    });
    expect(estimateRideTraffic({ km: 2, departAt: "18:30", rainChancePct: 80 })).toEqual({
      minutes: 14,
      level: "heavy",
      label: "Heavy traffic (rain)",
    });
  });

  it("uses baseDriveMinutes when provided and enforces minimum floor by distance", () => {
    expect(estimateRideTraffic({ km: 3, baseDriveMinutes: 10, departAt: "12:00" })).toEqual({
      minutes: 17,
      level: "moderate",
      label: "Moderate traffic",
    });
    expect(estimateRideTraffic({ km: 0.1, baseDriveMinutes: 0, departAt: "09:00" }).minutes).toBe(4);
    expect(estimateRideTraffic({ km: 0.3, baseDriveMinutes: 0.5, departAt: "09:00" }).minutes).toBe(5);
  });
});
