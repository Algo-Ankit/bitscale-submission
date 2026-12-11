import { describe, expect, it } from "vitest";
import { fakeFetch } from "./fake-fetch";
import { saturdayWeather } from "./weather";

const DAY = "2026-12-12";
const hoursOfDay = Array.from({ length: 24 }, (_, h) => `${DAY}T${String(h).padStart(2, "0")}:00`);

const forecast = (weatherCode: number) => ({
  daily: {
    weather_code: [weatherCode],
    temperature_2m_max: [29.7],
    temperature_2m_min: [15.9],
    precipitation_probability_max: [70],
    sunrise: [`${DAY}T06:31`],
    sunset: [`${DAY}T17:52`],
  },
  hourly: {
    time: hoursOfDay,
    temperature_2m: hoursOfDay.map((_, h) => 15 + h / 2),
    precipitation_probability: hoursOfDay.map((_, h) => (h >= 14 && h <= 16 ? 70 : 5)),
    weather_code: hoursOfDay.map((_, h) => (h >= 14 && h <= 16 ? 61 : 0)),
  },
});

describe("saturdayWeather", () => {
  it("summarises the day, its sunset and each daytime hour", async () => {
    const { fetchFn, urls } = fakeFetch(forecast(3));

    const weather = await saturdayWeather({ lat: 12.97, lon: 77.59, date: DAY }, fetchFn);

    expect(weather).toMatchObject({
      date: DAY,
      conditions: "cloudy",
      high_c: 29.7,
      low_c: 15.9,
      rain_chance_pct: 70,
      sunrise: "06:31",
      sunset: "17:52",
    });
    expect(weather.hours.map((hour) => hour.time)).toEqual(hoursOfDay.slice(8, 23).map((time) => time.slice(11)));
    expect(weather.hours.find((hour) => hour.time === "15:00")).toEqual({ time: "15:00", conditions: "rain", temp_c: 22.5, rain_chance_pct: 70 });
    expect(urls[0]).toContain("start_date=2026-12-12");
  });

  it.each([
    [0, "clear sky"],
    [61, "rain"],
    [95, "thunderstorms"],
  ])("describes weather code %i as %s", async (code, conditions) => {
    const { fetchFn } = fakeFetch(forecast(code));

    const weather = await saturdayWeather({ lat: 0, lon: 0, date: DAY }, fetchFn);

    expect(weather.conditions).toBe(conditions);
  });
});
