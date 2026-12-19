import {
  PICKUP_OVERHEAD_MIN,
  RAIN_THRESHOLD_PCT,
  rideMinutes,
  type DayTraffic,
  dayTraffic,
  type TrafficLevel,
  URBAN_DRIVE_MIN_PER_KM,
} from "./traffic";
import type { Weekday } from "./opening-hours";

export type TravelMode = "walk" | "bike_taxi" | "auto" | "cab";

export interface TravelOption {
  mode: TravelMode;
  label: string;
  minutes: number;
}

export interface TravelOptions {
  options: TravelOption[];
  traffic: { level: TrafficLevel; label: string };
}

export interface TravelInput {
  day: Weekday;
  km: number;
  departAt: string;
  walkMinutes?: number;
  baseDriveMinutes?: number;
  liveTrafficRatio?: number;
  rainChancePct?: number;
  countryCode?: string;
}

const WALK_MIN_PER_KM = 12;
const AUTO_SLOWER_THAN_CAR = 1.2;
const BIKE_TAXI_PICKUP_MIN = 3;
const LIVE_HEAVY_RATIO = 1.35;
const LIVE_MODERATE_RATIO = 1.15;
const AUTO_COUNTRIES = new Set(["in", "pk", "bd", "lk"]);
const BIKE_TAXI_COUNTRIES = new Set(["in", "pk", "bd", "np", "id", "vn", "th"]);

export function travelOptions({
  day,
  km,
  departAt,
  walkMinutes,
  baseDriveMinutes,
  liveTrafficRatio,
  rainChancePct = 0,
  countryCode = "",
}: TravelInput): TravelOptions {
  const { multiplier, level, label } =
    liveTrafficRatio === undefined ? dayTraffic(day, departAt, rainChancePct) : liveTraffic(liveTrafficRatio);
  const baseDrive = baseDriveMinutes ?? km * URBAN_DRIVE_MIN_PER_KM;
  const country = countryCode.toLowerCase();
  const options: TravelOption[] = [{ mode: "walk", label: "Walk", minutes: Math.max(1, Math.round(walkMinutes ?? km * WALK_MIN_PER_KM)) }];

  if (BIKE_TAXI_COUNTRIES.has(country) && rainChancePct < RAIN_THRESHOLD_PCT) {
    const congestion = 1 + (multiplier - 1) / 2;
    options.push({ mode: "bike_taxi", label: "Bike taxi", minutes: rideMinutes(km, baseDrive * congestion + BIKE_TAXI_PICKUP_MIN) });
  }
  if (AUTO_COUNTRIES.has(country)) {
    options.push({
      mode: "auto",
      label: "Auto",
      minutes: rideMinutes(km, baseDrive * AUTO_SLOWER_THAN_CAR * multiplier + PICKUP_OVERHEAD_MIN),
    });
  }
  options.push({ mode: "cab", label: "Cab", minutes: rideMinutes(km, baseDrive * multiplier + PICKUP_OVERHEAD_MIN) });
  return { options, traffic: { level, label } };
}

function liveTraffic(ratio: number): DayTraffic {
  const level: TrafficLevel = ratio >= LIVE_HEAVY_RATIO ? "heavy" : ratio >= LIVE_MODERATE_RATIO ? "moderate" : "light";
  const name = level === "heavy" ? "Heavy" : level === "moderate" ? "Moderate" : "Light";
  return { multiplier: ratio, level, label: `${name} traffic (live)` };
}
