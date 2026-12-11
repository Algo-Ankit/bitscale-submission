import { describe, expect, it } from "vitest";
import type { HourForecast, Weather } from "./data/weather";
import { stopForecast, weatherAdvice } from "./weather-advice";

function day(overrides: (hour: number) => Partial<HourForecast> = () => ({}), sunset = "17:52"): Weather {
  return {
    date: "2026-12-12",
    conditions: "clear sky",
    high_c: 26,
    low_c: 16,
    rain_chance_pct: 5,
    sunrise: "06:30",
    sunset,
    hours: Array.from({ length: 15 }, (_, i) => ({
      time: `${String(8 + i).padStart(2, "0")}:00`,
      conditions: "clear sky",
      temp_c: 22,
      rain_chance_pct: 5,
      ...overrides(8 + i),
    })),
  };
}

const rainyAfternoon = (hour: number) => (hour >= 14 && hour <= 16 ? { conditions: "rain", rain_chance_pct: hour === 15 ? 80 : 65 } : {});

describe("weatherAdvice", () => {
  it("calls a dry, mild day good for outdoor stops and suggests the clear sunset", () => {
    expect(weatherAdvice(day())).toEqual([
      "Dry and mild all day: parks, walks, markets and other outdoor stops work well.",
      "Clear sky at sunset (17:52): if the plan reaches it, a viewpoint, waterfront, rooftop or park from about 17:20 suits a strolling mood; for a café mood pick one with a view.",
    ]);
  });

  it("names the rain window and asks for indoor places that are good in rain", () => {
    expect(weatherAdvice(day(rainyAfternoon))[0]).toBe(
      "Rain likely 14:00–17:00 (up to 80%): no outdoor stops then. Pick places that are good in rain: museums, galleries, covered markets, bookshops, cafés.",
    );
  });

  it("warns about showers, heat and a sunset hidden by cloud", () => {
    const advice = weatherAdvice(
      day((hour) => ({
        ...(hour === 10 ? { rain_chance_pct: 40 } : {}),
        ...(hour >= 13 && hour <= 15 ? { temp_c: 35 } : {}),
        ...(hour === 17 ? { conditions: "cloudy" } : {}),
      })),
    );

    expect(advice).toEqual([
      "Showers possible 10:00–11:00 (up to 40%): keep that stop indoors or close to cover.",
      "Hot 13:00–16:00 (up to 35°C): shade or indoors in those hours.",
      "Cloudy at sunset (17:52): don't promise a sunset view.",
    ]);
  });

  it("says nothing about a sunset after the planning day ends", () => {
    expect(weatherAdvice(day(undefined, "22:40")).some((line) => line.includes("sunset"))).toBe(false);
  });

  it("handles a sunset right on an exact hour (e.g. 18:00)", () => {
    const advice = weatherAdvice(day(undefined, "18:00"));
    expect(advice).toContain(
      "Clear sky at sunset (18:00): if the plan reaches it, a viewpoint, waterfront, rooftop or park from about 17:30 suits a strolling mood; for a café mood pick one with a view.",
    );
  });

  it("does not emit negative clock times for early or polar sunsets before 00:30", () => {
    const polar: Weather = {
      ...day(undefined, "00:15"),
      hours: [{ time: "00:00", conditions: "clear sky", temp_c: 10, rain_chance_pct: 5 }],
    };
    const advice = weatherAdvice(polar);
    expect(advice.join(" ")).toContain("from about 00:00");
    expect(advice.join(" ")).not.toContain("-");
  });
});

describe("stopForecast", () => {
  it("reports the wettest hour a stop overlaps", () => {
    expect(stopForecast(day(rainyAfternoon), "14:30", "15:30")).toEqual({ text: "Rain likely, 80%", tone: "rain" });
  });

  it("reports conditions and temperature on a dry stop, and the sunset when the stop spans it", () => {
    expect(stopForecast(day(), "10:00", "11:00")).toEqual({ text: "Clear sky, 22°C", tone: "dry" });
    expect(stopForecast(day(), "17:30", "18:30")).toEqual({ text: "Clear sky, 22°C · sunset 17:52", tone: "sunset" });
  });
});
