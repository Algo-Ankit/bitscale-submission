import { fetchJson } from "./http";

export interface HourForecast {
  time: string;
  conditions: string;
  temp_c: number;
  rain_chance_pct: number;
}

export interface Weather {
  date: string;
  conditions: string;
  high_c: number;
  low_c: number;
  rain_chance_pct: number;
  sunrise: string;
  sunset: string;
  hours: HourForecast[];
}

interface ForecastResponse {
  daily: {
    weather_code: number[];
    temperature_2m_max: number[];
    temperature_2m_min: number[];
    precipitation_probability_max: number[];
    sunrise: string[];
    sunset: string[];
  };
  hourly: {
    time: string[];
    temperature_2m: number[];
    precipitation_probability: number[];
    weather_code: number[];
  };
}

const FIRST_HOUR = 8;
const LAST_HOUR = 22;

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

const describe = (code: number) => WMO_CONDITIONS.find(([maxCode]) => code <= maxCode)?.[1] ?? "unknown";
const clockOf = (isoTime: string) => isoTime.slice(11, 16);

export async function saturdayWeather(
  { lat, lon, date }: { lat: number; lon: number; date: string },
  fetchFn: typeof fetch = fetch,
): Promise<Weather> {
  const params = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset",
    hourly: "temperature_2m,precipitation_probability,weather_code",
    timezone: "auto",
    start_date: date,
    end_date: date,
  });
  const { daily, hourly } = await fetchJson<ForecastResponse>(
    fetchFn,
    "Weather service",
    `https://api.open-meteo.com/v1/forecast?${params}`,
  );
  return {
    date,
    conditions: describe(daily.weather_code[0]),
    high_c: daily.temperature_2m_max[0],
    low_c: daily.temperature_2m_min[0],
    rain_chance_pct: daily.precipitation_probability_max[0],
    sunrise: clockOf(daily.sunrise[0]),
    sunset: clockOf(daily.sunset[0]),
    hours: hourly.time.slice(FIRST_HOUR, LAST_HOUR + 1).map((time, i) => ({
      time: clockOf(time),
      conditions: describe(hourly.weather_code[FIRST_HOUR + i]),
      temp_c: hourly.temperature_2m[FIRST_HOUR + i],
      rain_chance_pct: hourly.precipitation_probability[FIRST_HOUR + i],
    })),
  };
}
