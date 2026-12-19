const UNIT_MINUTES: Record<string, number> = { h: 60, m: 1 };
const HOURS_AND_MINUTES = /\b(\d{1,2}):([0-5]\d)\b/;
const CLOCKS = /\b\d{1,2}:\d{2}\b/g;
const AMOUNT = /(\d+(?:\.\d+)?)\s*(h|m)?/g;

/** Minutes in "4 hours", "1h30", "1 hour 30", "90 min" or "1:30"; a bare number after hours counts as minutes. */
export function parseDuration(text: string): number | null {
  const lower = text.toLowerCase();
  let total = 0;
  let found = false;
  let afterHours = false;
  for (const [, amount, unit] of lower.replace(CLOCKS, " ").matchAll(AMOUNT)) {
    if (unit) {
      total += Number(amount) * UNIT_MINUTES[unit];
      found = true;
      afterHours = unit === "h";
    } else if (afterHours) {
      total += Number(amount);
      afterHours = false;
    }
  }
  if (found) return total;
  const clock = HOURS_AND_MINUTES.exec(lower);
  return clock ? Number(clock[1]) * 60 + Number(clock[2]) : null;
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
