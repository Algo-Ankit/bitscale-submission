/**
 * Clock times as people read them where the plan happens. Plans store 24-hour "HH:MM";
 * India (and anywhere we don't know) reads "4:00 PM", most of Europe reads "16:00".
 */
const TWELVE_HOUR = new Set(["in", "us", "ca", "au", "nz", "ph", "pk", "bd", "lk", "np", "eg", "sa", "my"]);

export function usesTwelveHour(countryCode?: string): boolean {
  return !countryCode || TWELVE_HOUR.has(countryCode.toLowerCase());
}

const CLOCK = /^(\d{1,2}):(\d{2})$/;

function parts(hhmm: string, countryCode?: string): { time: string; meridiem?: string } | undefined {
  const match = CLOCK.exec(hhmm.trim());
  if (!match) return undefined;
  const hours = Number(match[1]) % 24;
  const minutes = match[2];
  if (!usesTwelveHour(countryCode)) return { time: `${String(hours).padStart(2, "0")}:${minutes}` };
  return { time: `${hours % 12 === 0 ? 12 : hours % 12}:${minutes}`, meridiem: hours < 12 ? "AM" : "PM" };
}

export function displayTime(hhmm: string, countryCode?: string): string {
  const p = parts(hhmm, countryCode);
  if (!p) return hhmm;
  return p.meridiem ? `${p.time} ${p.meridiem}` : p.time;
}

/** "4:00 to 9:00 PM", or "11:30 AM to 2:00 PM" when the two ends differ. */
export function displaySpan(from: string, to: string, countryCode?: string): string {
  const a = parts(from, countryCode);
  const b = parts(to, countryCode);
  if (!a || !b) return `${from} to ${to}`;
  if (!a.meridiem || !b.meridiem) return `${a.time} to ${b.time}`;
  return a.meridiem === b.meridiem
    ? `${a.time} to ${b.time} ${b.meridiem}`
    : `${a.time} ${a.meridiem} to ${b.time} ${b.meridiem}`;
}
