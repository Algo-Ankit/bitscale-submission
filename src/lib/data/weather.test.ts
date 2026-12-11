import { describe, expect, it } from "vitest";
import { fakeFetch } from "./fake-fetch";
import { saturdayWeather } from "./weather";

const forecast = (weatherCode: number) => ({
  daily: {
    time: ["2026-12-12"],
    weather_code: [weatherCode],
    temperature_2m_max: [29.7],
    temperature_2m_min: [15.9],
    precipitation_probability_max: [70],
  },
});

describe("saturdayWeather", () => {
  it("summarises the day's forecast for the requested date", async () => {
    const { fetchFn, urls } = fakeFetch(forecast(3));

    const weather = await saturdayWeather({ lat: 12.97, lon: 77.59, date: "2026-12-12" }, fetchFn);

    expect(weather).toEqual({ date: "2026-12-12", conditions: "cloudy", high_c: 29.7, low_c: 15.9, rain_chance_pct: 70 });
    expect(urls[0]).toContain("start_date=2026-12-12");
  });

  it.each([
    [0, "clear sky"],
    [61, "rain"],
    [95, "thunderstorms"],
  ])("describes weather code %i as %s", async (code, conditions) => {
    const { fetchFn } = fakeFetch(forecast(code));

    const weather = await saturdayWeather({ lat: 0, lon: 0, date: "2026-12-12" }, fetchFn);

    expect(weather.conditions).toBe(conditions);
  });
});
