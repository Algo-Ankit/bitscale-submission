import type { HourForecast, Weather } from "./data/weather";
import { clockMinutes, formatClock } from "./time";

export const LIKELY_RAIN_PCT = 60;
const POSSIBLE_RAIN_PCT = 30;
const HOT_C = 32;
const COLD_C = 8;
const SUNSET_LEAD_MINUTES = 30;
const PLANNING_DAY_ENDS = "22:00";
const CLEAR_SKIES = new Set(["clear sky", "partly cloudy"]);

export interface StopForecast {
  text: string;
  tone: "rain" | "showers" | "dry" | "sunset";
}

export function hoursDuring(hours: HourForecast[], start: string, end: string): HourForecast[] {
  return hours.filter((hour) => clockMinutes(hour.time) < clockMinutes(end) && clockMinutes(hour.time) + 60 > clockMinutes(start));
}

export function weatherAdvice({ hours, sunset }: Weather): string[] {
  const rain = runs(hours, (hour) => hour.rain_chance_pct >= LIKELY_RAIN_PCT);
  const showers = runs(hours, (hour) => hour.rain_chance_pct >= POSSIBLE_RAIN_PCT && hour.rain_chance_pct < LIKELY_RAIN_PCT);
  const hot = runs(hours, (hour) => hour.temp_c >= HOT_C);
  const cold = runs(hours, (hour) => hour.temp_c <= COLD_C);
  const wettest = (run: HourForecast[]) => Math.max(...run.map((hour) => hour.rain_chance_pct));
  const advice = [
    ...rain.map(
      (run) =>
        `Rain likely ${span(run)} (up to ${wettest(run)}%): no outdoor stops then. Pick places that are good in rain: museums, galleries, covered markets, bookshops, cafés.`,
    ),
    ...showers.map((run) => `Showers possible ${span(run)} (up to ${wettest(run)}%): keep that stop indoors or close to cover.`),
    ...hot.map((run) => `Hot ${span(run)} (up to ${Math.max(...run.map((hour) => hour.temp_c))}°C): shade or indoors in those hours.`),
    ...cold.map((run) => `Cold ${span(run)} (down to ${Math.min(...run.map((hour) => hour.temp_c))}°C): keep outdoor stops short.`),
  ];
  if (advice.length === 0) advice.push("Dry and mild all day: parks, walks, markets and other outdoor stops work well.");
  const sunsetAdvice = adviceAtSunset(hours, sunset);
  return sunsetAdvice ? [...advice, sunsetAdvice] : advice;
}

export function stopForecast({ hours, sunset }: Weather, start: string, end: string): StopForecast | undefined {
  const during = hoursDuring(hours, start, end);
  if (during.length === 0) return undefined;
  const wettest = during.reduce((a, b) => (b.rain_chance_pct > a.rain_chance_pct ? b : a));
  if (wettest.rain_chance_pct >= LIKELY_RAIN_PCT) return { text: `Rain likely, ${wettest.rain_chance_pct}%`, tone: "rain" };
  if (wettest.rain_chance_pct >= POSSIBLE_RAIN_PCT) return { text: `Showers possible, ${wettest.rain_chance_pct}%`, tone: "showers" };
  const text = `${capitalise(during[0].conditions)}, ${Math.round(during[0].temp_c)}°C`;
  const atSunset = clockMinutes(sunset) >= clockMinutes(start) && clockMinutes(sunset) < clockMinutes(end);
  return atSunset ? { text: `${text} · sunset ${sunset}`, tone: "sunset" } : { text, tone: "dry" };
}

function adviceAtSunset(hours: HourForecast[], sunset: string): string | undefined {
  const sunsetMin = clockMinutes(sunset);
  if (sunsetMin >= clockMinutes(PLANNING_DAY_ENDS)) return undefined;
  const hour = hours.find((h) => clockMinutes(h.time) <= sunsetMin && sunsetMin < clockMinutes(h.time) + 60);
  if (!hour) return undefined;
  if (CLEAR_SKIES.has(hour.conditions) && hour.rain_chance_pct < POSSIBLE_RAIN_PCT) {
    const leadMin = Math.max(0, sunsetMin - SUNSET_LEAD_MINUTES);
    const from = formatClock(Math.floor(leadMin / 5) * 5);
    return `Clear sky at sunset (${sunset}): if the plan reaches it, a viewpoint, waterfront, rooftop or park from about ${from} suits a strolling mood; for a café mood pick one with a view.`;
  }
  return `${capitalise(hour.conditions)} at sunset (${sunset}): don't promise a sunset view.`;
}

function runs(hours: HourForecast[], matches: (hour: HourForecast) => boolean): HourForecast[][] {
  const found: HourForecast[][] = [];
  hours.forEach((hour, i) => {
    if (!matches(hour)) return;
    if (i > 0 && matches(hours[i - 1])) found[found.length - 1].push(hour);
    else found.push([hour]);
  });
  return found;
}

const span = (run: HourForecast[]) => `${run[0].time}–${formatClock(clockMinutes(run[run.length - 1].time) + 60)}`;
const capitalise = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
