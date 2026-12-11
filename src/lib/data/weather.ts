import { fetchJson } from "./http";

export interface Weather {
  date: string;
  conditions: string;
  high_c: number;
  low_c: number;
  rain_chance_pct: number;
}

interface ForecastResponse {
  daily: {
    weather_code: number[];
    temperature_2m_max: number[];
    temperature_2m_min: number[];
    precipitation_probability_max: number[];
  };
}

const WMO_CONDITIONS: [maxCode: number, label: string][] = [
  [0, "clear sky"],
  [2, "partly cloudy"],
  [3, "cloudy"],
  [48, "fog"],
  [57, "drizzle"],
  [67, "rain"],
  [77, "snow"],
  [82, "rain showers"],
  [86, "snow showers"],
  [99, "thunderstorms"],
];

export async function saturdayWeather(
  { lat, lon, date }: { lat: number; lon: number; date: string },
  fetchFn: typeof fetch = fetch,
): Promise<Weather> {
  const params = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max",
    timezone: "auto",
    start_date: date,
    end_date: date,
  });
  const { daily } = await fetchJson<ForecastResponse>(fetchFn, "Weather service", `https://api.open-meteo.com/v1/forecast?${params}`);
  const code = daily.weather_code[0];
  return {
    date,
    conditions: WMO_CONDITIONS.find(([maxCode]) => code <= maxCode)?.[1] ?? "unknown",
    high_c: daily.temperature_2m_max[0],
    low_c: daily.temperature_2m_min[0],
    rain_chance_pct: daily.precipitation_probability_max[0],
  };
}
