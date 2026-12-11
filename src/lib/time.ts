const UNIT_MINUTES: Record<string, number> = { h: 60, m: 1 };

export function parseDuration(text: string): number | null {
  const parts = [...text.toLowerCase().matchAll(/(\d+(?:\.\d+)?)\s*(h|m)/g)];
  if (parts.length === 0) return null;
  return parts.reduce((total, [, amount, unit]) => total + Number(amount) * UNIT_MINUTES[unit], 0);
}

const SATURDAY = 6;
const DAY_MS = 24 * 60 * 60 * 1000;

export function nextSaturday(from: Date): string {
  const daysAhead = (SATURDAY - from.getUTCDay() + 7) % 7;
  return new Date(from.getTime() + daysAhead * DAY_MS).toISOString().slice(0, 10);
}

export function clockMinutes(hhmm: string): number {
  const [hours, minutes] = hhmm.split(":").map(Number);
  return hours * 60 + minutes;
}

const MAX_CLOCK_MINUTES = 23 * 60 + 59;

export function formatClock(minutes: number): string {
  const clamped = Math.min(MAX_CLOCK_MINUTES, Math.max(0, Math.round(minutes)));
  return `${String(Math.floor(clamped / 60)).padStart(2, "0")}:${String(clamped % 60).padStart(2, "0")}`;
}

export function formatSpan(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} min`;
  return rest === 0 ? `${hours}h` : `${hours}h ${rest}m`;
}
