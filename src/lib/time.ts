const UNIT_MINUTES: Record<string, number> = { h: 60, m: 1 };
const WHOLE_CLOCK = /^(\d):([0-5]\d)$/;
const MAX_DURATION_CHARS = 40;
const CLOCKS = /\b\d{1,2}:\d{2}\b/g;
const AMOUNT = /(\d+(?:\.\d+)?)\s*(?:(h)(?:ours?|rs?|r)?|(m)(?:in(?:ute)?s?)?)(?![a-z])/g;
const TRAILING_MINUTES = /\d(?:\.\d+)?\s*h[a-z]*\.?\s*(?:,\s*)?(?:and\s*)?(\d{1,2})\s*$/;

/** Minutes in "4 hours", "1h30", "1 hour 30", "90 min" or "1:30", rounded to whole minutes; null past 40 characters. */
export function parseDuration(text: string): number | null {
  if (text.length > MAX_DURATION_CHARS) return null;
  const lower = text.toLowerCase().trim();
  const clock = WHOLE_CLOCK.exec(lower);
  if (clock) return Number(clock[1]) * 60 + Number(clock[2]);
  const words = lower.replace(CLOCKS, " ");
  const parts = [...words.matchAll(AMOUNT)];
  if (parts.length === 0) return null;
  let total = parts.reduce((sum, [, amount, hours, minutes]) => sum + Number(amount) * UNIT_MINUTES[hours ?? minutes], 0);
  const tail = TRAILING_MINUTES.exec(words);
  if (tail && Number(tail[1]) < 60) total += Number(tail[1]);
  return Math.round(total);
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
