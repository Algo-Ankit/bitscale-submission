import { describe, expect, it } from "vitest";
import type { Weather } from "./data/weather";
import { mixHex, moodOf, skyScene, sunAt, weatherAt } from "./sky";

const weather: Weather = {
  date: "2026-12-12",
  conditions: "partly cloudy",
  high_c: 28,
  low_c: 16,
  rain_chance_pct: 40,
  sunrise: "06:30",
  sunset: "18:30",
  hours: [
    { time: "10:00", conditions: "clear sky", temp_c: 22, rain_chance_pct: 0 },
    { time: "14:00", conditions: "overcast", temp_c: 27, rain_chance_pct: 20 },
    { time: "16:00", conditions: "rain", temp_c: 24, rain_chance_pct: 80 },
  ],
};

describe("mixHex", () => {
  it("returns the ends and the midpoint", () => {
    expect(mixHex("#000000", "#ffffff", 0)).toBe("#000000");
    expect(mixHex("#000000", "#ffffff", 1)).toBe("#ffffff");
    expect(mixHex("#000000", "#ffffff", 0.5)).toBe("#808080");
  });
});

describe("moodOf", () => {
  it("reads tired or calm moods as mellow, even with a hopeful second half", () => {
    expect(moodOf("tired but wants to do something fun")).toBe("mellow");
    expect(moodOf("Cozy and slow")).toBe("mellow");
  });

  it("reads restless, curious or energetic moods as bright", () => {
    expect(moodOf("curious and restless")).toBe("bright");
    expect(moodOf("ENERGETIC")).toBe("bright");
  });

  it("reads date moods as romantic and anything else as neutral", () => {
    expect(moodOf("a romantic date")).toBe("romantic");
    expect(moodOf("")).toBe("neutral");
  });
});

describe("sunAt", () => {
  it("sits on the left horizon at sunrise, highest at midday and on the right at sunset", () => {
    expect(sunAt(6.5, 6.5, 18.5)).toEqual({ x: 0, altitude: 0 });
    expect(sunAt(12.5, 6.5, 18.5)).toEqual({ x: 0.5, altitude: 1 });
    expect(sunAt(18.5, 6.5, 18.5).x).toBe(1);
  });

  it("goes below the horizon after sunset", () => {
    expect(sunAt(20, 6.5, 18.5).altitude).toBeLessThan(0);
  });
});

describe("weatherAt", () => {
  it("uses the forecast hour that covers the time", () => {
    expect(weatherAt(weather, 10.5)).toEqual({ cloud: 0, rain: false });
    expect(weatherAt(weather, 14.25).cloud).toBeGreaterThan(0.5);
    expect(weatherAt(weather, 16)).toMatchObject({ rain: true });
  });

  it("falls back to the nearest earlier hour, and to clear skies before the first", () => {
    expect(weatherAt(weather, 15)).toEqual(weatherAt(weather, 14));
    expect(weatherAt(weather, 8)).toEqual({ cloud: 0, rain: false });
  });
});

describe("skyScene", () => {
  it("is darker at night than at midday", () => {
    const noon = skyScene({ hour: 12.5, mood: "neutral" });
    const night = skyScene({ hour: 22, mood: "neutral" });
    expect(luminance(night.top)).toBeLessThan(luminance(noon.top));
    expect(night.stars).toBeGreaterThan(0);
    expect(noon.stars).toBe(0);
  });

  it("takes sunrise and sunset from the forecast", () => {
    const scene = skyScene({ hour: 18.5, mood: "neutral", weather });
    expect(scene.sun.x).toBe(1);
  });

  it("greys the sky and adds rain when the forecast says rain", () => {
    const clear = skyScene({ hour: 16, mood: "neutral" });
    const wet = skyScene({ hour: 16, mood: "neutral", weather });
    expect(wet.rain).toBe(true);
    expect(wet.cloud).toBeGreaterThan(clear.cloud);
    expect(saturation(wet.top)).toBeLessThan(saturation(clear.top));
  });

  it("warms the sky for a mellow mood", () => {
    const neutral = skyScene({ hour: 11, mood: "neutral" });
    const mellow = skyScene({ hour: 11, mood: "mellow" });
    expect(red(mellow.horizon)).toBeGreaterThanOrEqual(red(neutral.horizon));
    expect(mellow.horizon).not.toBe(neutral.horizon);
  });
});

function channels(hex: string): number[] {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
}

function luminance(hex: string): number {
  const [r, g, b] = channels(hex);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function saturation(hex: string): number {
  const values = channels(hex);
  return Math.max(...values) - Math.min(...values);
}

function red(hex: string): number {
  return channels(hex)[0];
}
