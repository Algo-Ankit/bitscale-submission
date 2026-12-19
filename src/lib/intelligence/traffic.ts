import { isWeekend } from "../plan-day";
import { clockMinutes } from "../time";
import type { Weekday } from "./opening-hours";

export type TrafficLevel = "light" | "moderate" | "heavy";

export interface DayTraffic {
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
  day: Weekday;
  km: number;
  baseDriveMinutes?: number;
  departAt: string;
  rainChancePct?: number;
}

type Band = [endsAt: number, multiplier: number, level: TrafficLevel];

const WEEKEND_BANDS: Band[] = [
  [10 * 60 + 30, 1.0, "light"],
  [16 * 60 + 30, 1.25, "moderate"],
  [21 * 60 + 30, 1.55, "heavy"],
];
const WEEKDAY_BANDS: Band[] = [
  [8 * 60, 1.0, "light"],
  [11 * 60, 1.55, "heavy"],
  [17 * 60, 1.25, "moderate"],
  [21 * 60, 1.55, "heavy"],
];
export const URBAN_DRIVE_MIN_PER_KM = 2.75;
export const PICKUP_OVERHEAD_MIN = 4;
export const RAIN_THRESHOLD_PCT = 60;
const RAIN_MULTIPLIER = 0.25;
const LABELS: Record<TrafficLevel, string> = { light: "Light traffic", moderate: "Moderate traffic", heavy: "Heavy traffic" };

export function dayTraffic(day: Weekday, departAt: string, rainChancePct = 0): DayTraffic {
  const departMin = clockMinutes(departAt);
  const bands = isWeekend(day) ? WEEKEND_BANDS : WEEKDAY_BANDS;
  let [, multiplier, level] = bands.find(([endsAt]) => departMin < endsAt) ?? ([Infinity, 1.0, "light"] as Band);

  const rainy = rainChancePct >= RAIN_THRESHOLD_PCT;
  if (rainy) {
    multiplier += RAIN_MULTIPLIER;
    if (level === "light") level = "moderate";
    else if (level === "moderate") level = "heavy";
  }
  return { multiplier, level, label: rainy ? `${LABELS[level]} (rain)` : LABELS[level] };
}

export function estimateRideTraffic({ day, km, baseDriveMinutes, departAt, rainChancePct = 0 }: RideTrafficInput): RideEstimate {
  const { multiplier, level, label } = dayTraffic(day, departAt, rainChancePct);
  const baseDrive = baseDriveMinutes ?? km * URBAN_DRIVE_MIN_PER_KM;
  return { minutes: rideMinutes(km, baseDrive * multiplier + PICKUP_OVERHEAD_MIN), level, label };
}

export function rideMinutes(km: number, rawMinutes: number): number {
  const minutes = Math.ceil(rawMinutes);
  return km > 0.2 ? Math.max(5, minutes) : Math.max(1, minutes);
}
