import { clockMinutes } from "../time";

export type TrafficLevel = "light" | "moderate" | "heavy";

export interface SaturdayTraffic {
  multiplier: number;
  level: TrafficLevel;
  label: string;
}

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
export const URBAN_DRIVE_MIN_PER_KM = 2.75;
export const PICKUP_OVERHEAD_MIN = 4;
export const RAIN_THRESHOLD_PCT = 60;
const RAIN_MULTIPLIER = 0.25;
const LABELS: Record<TrafficLevel, string> = { light: "Light traffic", moderate: "Moderate traffic", heavy: "Heavy traffic" };

export function saturdayTraffic(departAt: string, rainChancePct = 0): SaturdayTraffic {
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
  return { multiplier, level, label: rainy ? `${LABELS[level]} (rain)` : LABELS[level] };
}

export function estimateRideTraffic({ km, baseDriveMinutes, departAt, rainChancePct = 0 }: RideTrafficInput): RideEstimate {
  const { multiplier, level, label } = saturdayTraffic(departAt, rainChancePct);
  const baseDrive = baseDriveMinutes ?? km * URBAN_DRIVE_MIN_PER_KM;
  return { minutes: rideMinutes(km, baseDrive * multiplier + PICKUP_OVERHEAD_MIN), level, label };
}

export function rideMinutes(km: number, rawMinutes: number): number {
  const minutes = Math.ceil(rawMinutes);
  return km > 0.2 ? Math.max(5, minutes) : Math.max(1, minutes);
}
