import type { Weekday } from "./intelligence/opening-hours";
import { clockMinutes, formatClock } from "./time";

export const DEFAULT_TIMEZONE = "Asia/Kolkata";
export const MAX_DAYS_AHEAD = 13;
export const DAY_ENDS_AT = "22:00";
const START_LEAD_MINUTES = 10;
const CLOCK_STEP_MINUTES = 5;
const EVENING_HOUR = 18;
const DAY_CHOICES = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

const WEEKDAYS: Weekday[] = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const DAY_NAMES: Record<Weekday, string> = {
  Mo: "Monday",
  Tu: "Tuesday",
  We: "Wednesday",
  Th: "Thursday",
  Fr: "Friday",
  Sa: "Saturday",
  Su: "Sunday",
};

export interface PlanDay {
  date: string;
  weekday: Weekday;
  name: string;
  timezone: string;
  today: boolean;
  earliestStart?: string;
}

export type PlanDayResult = { ok: true; day: PlanDay } | { ok: false; message: string };

const asUtc = (date: string) => new Date(`${date}T00:00:00Z`);

export function isCalendarDate(text: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const parsed = asUtc(text);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === text;
}

export function isTimeZone(zone: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

export function addDays(date: string, days: number): string {
  return new Date(asUtc(date).getTime() + days * DAY_MS).toISOString().slice(0, 10);
}

export function weekdayOf(date: string): Weekday {
  return WEEKDAYS[asUtc(date).getUTCDay()];
}

export const nameOfDay = (weekday: Weekday) => DAY_NAMES[weekday];
export const weekdayName = (date: string) => DAY_NAMES[weekdayOf(date)];
export const isWeekend = (weekday: Weekday) => weekday === "Sa" || weekday === "Su";

function partsIn(zone: string, now: Date): Record<string, string> {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  return Object.fromEntries(parts.map(({ type, value }) => [type, value]));
}

export function todayIn(zone: string, now: Date): string {
  const { year, month, day } = partsIn(zone, now);
  return `${year}-${month}-${day}`;
}

export function nowMinutesIn(zone: string, now: Date): number {
  const { hour, minute } = partsIn(zone, now);
  return Number(hour) * 60 + Number(minute);
}

export function zonedUnix(date: string, hhmm: string, zone: string): number {
  const [year, month, day] = date.split("-").map(Number);
  const wall = Date.UTC(year, month - 1, day, Math.floor(clockMinutes(hhmm) / 60), clockMinutes(hhmm) % 60);
  const offsetAt = (instant: number) => {
    const p = partsIn(zone, new Date(instant));
    return Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour), Number(p.minute)) - instant;
  };
  const first = wall - offsetAt(wall);
  return Math.floor((wall - offsetAt(first)) / 1000);
}

interface DayChoice {
  date: string;
  label: string;
}

export function dayChoices(now: Date, zone: string): DayChoice[] {
  return dayChoicesFrom(todayIn(zone, now));
}

export function dayChoicesFrom(today: string): DayChoice[] {
  return Array.from({ length: DAY_CHOICES }, (_, offset) => {
    const date = addDays(today, offset);
    const label = offset === 0 ? "Today" : offset === 1 ? "Tomorrow" : `${weekdayName(date).slice(0, 3)} ${Number(date.slice(8, 10))}`;
    return { date, label };
  });
}

/** Links shared before any day could be picked were all Saturday plans. */
export const plannedWeekday = (date?: string): Weekday => (date && isCalendarDate(date) ? weekdayOf(date) : "Sa");

export function pickPlanDate(date: string | undefined, zone: string, now: Date): string {
  const shown = dayChoices(now, zone).some((choice) => choice.date === date);
  return date && shown ? date : defaultPlanDate(now, zone);
}

export function defaultPlanDate(now: Date, zone: string): string {
  const today = todayIn(zone, now);
  return nowMinutesIn(zone, now) >= EVENING_HOUR * 60 ? addDays(today, 1) : today;
}

const roundUpToStep = (minutes: number) => Math.ceil(minutes / CLOCK_STEP_MINUTES) * CLOCK_STEP_MINUTES;

/** The last start or end a stop can have: plans finish on the day they start. */
export const LAST_STOP_END = "23:55";
const UNUSED_MINUTES_ALLOWED = 15;
const SHORTEST_STOP_MINUTES = 30;

export function resolvePlanDay(
  { date, timezone, start_time }: { date?: string; timezone?: string; start_time?: string },
  availableMinutes: number,
  now: Date,
): PlanDayResult {
  const zone = timezone ?? DEFAULT_TIMEZONE;
  const today = todayIn(zone, now);
  const planned = date ?? today;
  if (planned < today) return { ok: false, message: "Pick today or a later day." };
  if (planned > addDays(today, MAX_DAYS_AHEAD)) {
    return { ok: false, message: "You can plan up to 2 weeks ahead, while the forecast still holds." };
  }
  if (start_time && clockMinutes(start_time) + Math.max(availableMinutes - UNUSED_MINUTES_ALLOWED, SHORTEST_STOP_MINUTES) > clockMinutes(LAST_STOP_END)) {
    return { ok: false, message: "Plans have to end by midnight. Start earlier or plan for fewer hours." };
  }
  const weekday = weekdayOf(planned);
  const day: PlanDay = { date: planned, weekday, name: DAY_NAMES[weekday], timezone: zone, today: planned === today };
  if (!day.today) return { ok: true, day };

  const earliest = roundUpToStep(nowMinutesIn(zone, now) + START_LEAD_MINUTES);
  if (earliest + availableMinutes > clockMinutes(DAY_ENDS_AT)) {
    return { ok: false, message: "There isn't enough of today left for that. Pick tomorrow, or plan for less time." };
  }
  return { ok: true, day: { ...day, earliestStart: formatClock(earliest) } };
}
