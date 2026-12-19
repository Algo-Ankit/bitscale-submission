import { describe, expect, it } from "vitest";
import type { ClusterHop } from "../intelligence/cluster-places";
import type { PlanDay } from "../plan-day";
import { withLiveTraffic } from "./tools";

const day: PlanDay = { date: "2026-12-20", weekday: "Su", name: "Sunday", timezone: "Asia/Kolkata", today: false };
const hop = { from_id: "A", to_id: "B", km: 3, options: [{ mode: "walk", label: "Walk", minutes: 36 }], traffic: "light", traffic_label: "Light traffic" } as unknown as ClusterHop;

describe("live traffic on a hop", () => {
  it("BUG-13: hides the bike taxi in heavy rain on the live path too", () => {
    const wet = withLiveTraffic(hop, { km: 3, durationMinutes: 10, trafficMinutes: 14 }, "10:00", day, "in", 60);
    const dry = withLiveTraffic(hop, { km: 3, durationMinutes: 10, trafficMinutes: 14 }, "10:00", day, "in", 10);
    expect(wet.options.map((option) => option.mode)).not.toContain("bike_taxi");
    expect(dry.options.map((option) => option.mode)).toContain("bike_taxi");
  });

  it("BUG-06: labels traffic as estimated when Google gave no live figure", () => {
    const estimated = withLiveTraffic(hop, { km: 3, durationMinutes: 10 }, "10:00", day, "in", 0);
    const live = withLiveTraffic(hop, { km: 3, durationMinutes: 10, trafficMinutes: 10 }, "10:00", day, "in", 0);
    expect(estimated.traffic_label).not.toContain("(live)");
    expect(live.traffic_label).toBe("Light traffic (live)");
  });
});
