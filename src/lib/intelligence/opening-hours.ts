/**
 * Reads the common shapes of OpenStreetMap's opening_hours tag for one weekday.
 * Anything it does not fully understand (months, holidays, sunrise, comments)
 * comes back "unknown", so the planner never claims a place is open or closed on a guess.
 */

const DAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"] as const;
export type Weekday = (typeof DAYS)[number];

export type OpenStatus = "open" | "partial" | "closed" | "unknown";

interface Span {
  from: number;
  to: number;
}

const TIME_SPAN = /^([01]?\d|2[0-4]):([0-5]\d)\s*-\s*([0-4]?\d):([0-5]\d)$/;
const DAY_PART = /^(Mo|Tu|We|Th|Fr|Sa|Su)(-(Mo|Tu|We|Th|Fr|Sa|Su))?$/;
const OFF = /^(off|closed)$/i;

function daysIn(selector: string): Set<Weekday> | undefined {
  const days = new Set<Weekday>();
  for (const part of selector.split(",")) {
    const match = DAY_PART.exec(part.trim());
    if (!match) return undefined;
    const from = DAYS.indexOf(match[1] as Weekday);
    const to = match[3] ? DAYS.indexOf(match[3] as Weekday) : from;
    for (let i = from; ; i = (i + 1) % 7) {
      days.add(DAYS[i]);
      if (i === to) break;
    }
  }
  return days;
}

function spansIn(text: string): Span[] | undefined {
  const spans: Span[] = [];
  for (const part of text.split(",")) {
    const match = TIME_SPAN.exec(part.trim());
    if (!match) return undefined;
    const from = Number(match[1]) * 60 + Number(match[2]);
    let to = Number(match[3]) * 60 + Number(match[4]);
    if (to <= from) to += 24 * 60;
    spans.push({ from, to });
  }
  return spans;
}

/** Opening spans for one weekday in minutes from midnight, or undefined when the tag is beyond this reader. */
export function hoursOn(tag: string, day: Weekday): Span[] | undefined {
  const text = tag.trim();
  if (!text) return undefined;
  if (text === "24/7") return [{ from: 0, to: 24 * 60 }];
  let spans: Span[] = [];
  let matched = false;
  for (const raw of text.split(";")) {
    const rule = raw.trim();
    if (!rule) continue;
    const [first, ...rest] = rule.split(/\s+/);
    const startsWithDay = /^(Mo|Tu|We|Th|Fr|Sa|Su)/.test(first);
    const days = startsWithDay ? daysIn(first) : new Set<Weekday>(DAYS);
    const body = (startsWithDay ? rest : [first, ...rest]).join(" ").trim();
    if (!days) return undefined;
    // Read every rule, not only the ones for this day: a rule we cannot read may hide
    // the real hours, so the whole tag counts as unknown rather than "closed".
    const off = OFF.test(body);
    const ruleSpans = off ? [] : spansIn(body);
    if (!ruleSpans) return undefined;
    if (!days.has(day)) continue;
    matched = true;
    spans = ruleSpans;
  }
  return matched ? spans : [];
}

const DAY_MINUTES = 24 * 60;

const dayBefore = (day: Weekday): Weekday => DAYS[(DAYS.indexOf(day) + 6) % 7];

/** The day's own spans plus the part of the day before's spans that runs past midnight into it. */
function spansReaching(tag: string, day: Weekday): Span[] | undefined {
  const today = hoursOn(tag, day);
  const before = hoursOn(tag, dayBefore(day));
  if (!today || !before) return undefined;
  const carried = before.filter((span) => span.to > DAY_MINUTES).map((span) => ({ from: 0, to: Math.min(span.to - DAY_MINUTES, DAY_MINUTES) }));
  return [...carried, ...today];
}

/** Whether a place is open for the whole of a stop on that weekday. */
export function openStatus(tag: string | undefined, day: Weekday, start: number, end: number): OpenStatus {
  if (!tag) return "unknown";
  const spans = spansReaching(tag, day);
  if (!spans) return "unknown";
  if (spans.some((span) => span.from <= start && span.to >= end)) return "open";
  if (spans.some((span) => span.from < end && span.to > start)) return "partial";
  return "closed";
}
