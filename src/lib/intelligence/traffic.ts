import { clockMinutes } from "../time";

export type TrafficLevel = "light" | "moderate" | "heavy";

export interface RideEstimate {
  minutes: number;
  level: TrafficLevel;
  label: string;
}

export interface RideTrafficInput {
  km: number;
  baseDriveMinutes?: number;
  departAt: string;
  rainChancePct?: number;
}

const MORNING_LIGHT_END = 10 * 60 + 30;
const AFTERNOON_MODERATE_END = 16 * 60 + 30;
const EVENING_HEAVY_END = 21 * 60 + 30;
const URBAN_MIN_PER_KM = 2.75;
const PICKUP_OVERHEAD_MIN = 4;
const RAIN_THRESHOLD_PCT = 60;
const RAIN_MULTIPLIER = 0.25;

export function estimateRideTraffic({ km, baseDriveMinutes, departAt, rainChancePct = 0 }: RideTrafficInput): RideEstimate {
  const departMin = clockMinutes(departAt);
  let multiplier: number;
  let level: TrafficLevel;

  if (departMin < MORNING_LIGHT_END || departMin >= EVENING_HEAVY_END) {
    multiplier = 1.0;
    level = "light";
  } else if (departMin < AFTERNOON_MODERATE_END) {
    multiplier = 1.25;
    level = "moderate";
  } else {
    multiplier = 1.55;
    level = "heavy";
  }

  const rainy = rainChancePct >= RAIN_THRESHOLD_PCT;
  if (rainy) {
    multiplier += RAIN_MULTIPLIER;
    if (level === "light") level = "moderate";
    else if (level === "moderate") level = "heavy";
  }

  const baseDrive = baseDriveMinutes ?? km * URBAN_MIN_PER_KM;
  const rawMinutes = Math.ceil(baseDrive * multiplier + PICKUP_OVERHEAD_MIN);
  const minutes = km > 0.2 ? Math.max(5, rawMinutes) : Math.max(1, rawMinutes);
  const baseLabel = level === "light" ? "Light traffic" : level === "moderate" ? "Moderate traffic" : "Heavy traffic";

  return { minutes, level, label: rainy ? `${baseLabel} (rain)` : baseLabel };
}
