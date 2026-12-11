import type { Weather } from "./data/weather";
import { clockMinutes } from "./time";
import { LIKELY_RAIN_PCT } from "./weather-advice";

export type Mood = "mellow" | "bright" | "romantic" | "neutral";

export interface SkyScene {
  top: string;
  horizon: string;
  glow: string;
  sun: { x: number; altitude: number };
  cloud: number;
  rain: boolean;
  stars: number;
}

const DEFAULT_SUNRISE = 6.5;
const DEFAULT_SUNSET = 18.5;

const PALETTE: [hour: number, top: string, horizon: string][] = [
  [4, "#8580c0", "#c9a9d6"],
  [6.5, "#a3a6e0", "#ffc9a8"],
  [9, "#a8d2ff", "#fff0d8"],
  [12.5, "#8ec8ff", "#eaf5ff"],
  [16, "#a2c4f2", "#ffe6bd"],
  [18.5, "#a493d8", "#ffb48c"],
  [20, "#8a82c6", "#eaa6bd"],
  [22, "#7d79bb", "#b29fd2"],
];

const MOOD_TINT: Record<Mood, { top: string; horizon: string; amount: number } | undefined> = {
  mellow: { top: "#f3d3c8", horizon: "#ffc9a0", amount: 0.2 },
  bright: { top: "#7cc0ff", horizon: "#fff3c4", amount: 0.15 },
  romantic: { top: "#e7b8d8", horizon: "#ffb6cf", amount: 0.22 },
  neutral: undefined,
};

const MOOD_WORDS: [Mood, RegExp][] = [
  ["mellow", /\b(tired|lazy|relax\w*|calm|chill\w*|slow|cozy|cosy|quiet|sleepy|exhausted)\b/],
  ["romantic", /\b(romantic|date|love\w*|anniversary)\b/],
  ["bright", /\b(energetic|restless|excited|adventur\w*|active|curious|hyper|pumped)\b/],
];

const CLOUD_COVER: [RegExp, number][] = [
  [/thunder|rain|drizzle|shower/, 0.85],
  [/fog/, 0.8],
  [/overcast/, 0.75],
  [/partly/, 0.35],
  [/cloud/, 0.6],
  [/mainly clear/, 0.15],
  [/clear/, 0],
];

export function mixHex(from: string, to: string, amount: number): string {
  const channel = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  return `#${[0, 1, 2]
    .map((i) => Math.round(channel(from, i) + (channel(to, i) - channel(from, i)) * amount))
    .map((value) => value.toString(16).padStart(2, "0"))
    .join("")}`;
}

export function moodOf(text: string): Mood {
  const lower = text.toLowerCase();
  return MOOD_WORDS.find(([, words]) => words.test(lower))?.[0] ?? "neutral";
}

export function sunAt(hour: number, sunrise: number, sunset: number): { x: number; altitude: number } {
  const progress = (hour - sunrise) / (sunset - sunrise);
  const x = Math.min(1, Math.max(0, progress));
  if (progress < 0) return { x, altitude: progress * 2 };
  if (progress > 1) return { x, altitude: (1 - progress) * 2 };
  return { x, altitude: Math.sin(Math.PI * progress) };
}

export function weatherAt(weather: Weather, hour: number): { cloud: number; rain: boolean } {
  const current = weather.hours.filter((h) => clockMinutes(h.time) / 60 <= hour).at(-1);
  if (!current) return { cloud: 0, rain: false };
  const conditions = current.conditions.toLowerCase();
  const cloud = CLOUD_COVER.find(([words]) => words.test(conditions))?.[1] ?? 0.3;
  const rain = current.rain_chance_pct >= LIKELY_RAIN_PCT || /rain|drizzle|shower|thunder/.test(conditions);
  return { cloud, rain };
}

export function skyScene({ hour, mood, weather }: { hour: number; mood: Mood; weather?: Weather }): SkyScene {
  const sunrise = weather ? clockMinutes(weather.sunrise) / 60 : DEFAULT_SUNRISE;
  const sunset = weather ? clockMinutes(weather.sunset) / 60 : DEFAULT_SUNSET;
  const sun = sunAt(hour, sunrise, sunset);
  const { cloud, rain } = weather ? weatherAt(weather, hour) : { cloud: 0, rain: false };

  let [top, horizon] = paletteAt(hour);
  const tint = MOOD_TINT[mood];
  if (tint) {
    top = mixHex(top, tint.top, tint.amount);
    horizon = mixHex(horizon, tint.horizon, tint.amount);
  }
  top = mixHex(top, "#cfd3dd", cloud * 0.6);
  horizon = mixHex(horizon, "#dfe1e8", cloud * 0.5);
  if (rain) {
    top = mixHex(top, "#9ea9ba", 0.35);
    horizon = mixHex(horizon, "#b8c0cc", 0.35);
  }

  const afterDark = Math.max(hour - (sunset + 0.5), sunrise - 0.5 - hour);
  return {
    top,
    horizon,
    glow: mixHex("#ff9a5c", "#fff1b8", Math.min(1, Math.max(0, sun.altitude))),
    sun,
    cloud,
    rain,
    stars: Math.min(1, Math.max(0, afterDark / 1.5)),
  };
}

function paletteAt(hour: number): [string, string] {
  const first = PALETTE[0];
  const last = PALETTE[PALETTE.length - 1];
  if (hour <= first[0]) return [first[1], first[2]];
  if (hour >= last[0]) return [last[1], last[2]];
  const next = PALETTE.findIndex(([at]) => at > hour);
  const [fromHour, fromTop, fromHorizon] = PALETTE[next - 1];
  const [toHour, toTop, toHorizon] = PALETTE[next];
  const amount = (hour - fromHour) / (toHour - fromHour);
  return [mixHex(fromTop, toTop, amount), mixHex(fromHorizon, toHorizon, amount)];
}
