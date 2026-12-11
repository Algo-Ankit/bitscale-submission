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
