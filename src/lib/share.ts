import "./zod-setup";
import { compressToEncodedURIComponent } from "lz-string";
import { cache } from "react";
import { z } from "zod";
import type { AgentEvent } from "./agent/events";
import { MAX_PEOPLE, MAX_SHOWN_ISSUES, planSchema } from "./domain";
import { inflateShare } from "./lz-bounded";
import { money } from "./money";
import { isCalendarDate } from "./plan-day";
import { clockMinutes } from "./time";

type PlanEvent = Extract<AgentEvent, { type: "plan" }>;

/**
 * A shared plan travels inside the link itself, so sharing needs no database and no sign-in.
 * Only what the read-only view needs goes in: the plan, whether its check passed, the places it stops at
 * and the forecast. The start point stays out, because it can be the sender's own location.
 */
const SHARE_VERSION = 2;

/** Links past this length get cut by some chat apps, so the encoder refuses to make one. */
export const MAX_SHARE_LENGTH = 12_000;

/** A short link can unpack into a huge string, so anything past this is refused before parsing. */
const MAX_JSON_LENGTH = 50_000;

/** The only place details a shared view reads. Anything else (a website, a menu link) could send viewers somewhere the sender chose. */
const SHARED_DETAIL_KEYS = new Set([
  "opening_hours", "cuisine", "wheelchair", "diet:vegetarian", "diet:vegan",
  "wikidata", "wikimedia_commons", "wikipedia", "image",
]);

function safeDetails(details: Record<string, string>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(details).filter(
      ([key, value]) =>
        SHARED_DETAIL_KEYS.has(key) &&
        value.length <= 300 &&
        (key !== "image" || /^(File:|https:\/\/(commons|upload)\.wikimedia\.org\/)/i.test(value)),
    ),
  );
}

const placeSchema = z.object({
  id: z.string().max(40),
  name: z.string().max(160),
  category: z.string().max(60),
  lat: z.number(),
  lon: z.number(),
  distance_km: z.number(),
  address: z.string().max(240).optional(),
  details: z
    .record(z.string().max(40), z.string())
    .refine((details) => Object.keys(details).length <= 30)
    .transform(safeDetails)
    .default({}),
});

const weatherSchema = z.object({
  date: z.string(),
  conditions: z.string(),
  high_c: z.number(),
  low_c: z.number(),
  rain_chance_pct: z.number(),
  sunrise: z.string(),
  sunset: z.string(),
  hours: z
    .array(z.object({ time: z.string(), conditions: z.string(), temp_c: z.number(), rain_chance_pct: z.number() }))
    .max(48),
});

const sharedPlanSchema = z.object({
  v: z.union([z.literal(1), z.literal(SHARE_VERSION)]),
  city: z.string().max(120).optional(),
  budget: z.number().positive(),
  people: z.number().int().min(1).max(MAX_PEOPLE).default(1),
  plan: planSchema.refine(
    (plan) => plan.headline.length <= 120 && plan.summary.length <= 400 && plan.stops.length <= 12,
  ),
  check: z.object({
    total_cost: z.number(),
    total_minutes: z.number(),
    passed: z.boolean().optional(),
    issues: z
      .array(z.object({ severity: z.enum(["error", "warning"]), message: z.string().max(400) }))
      .max(MAX_SHOWN_ISSUES)
      .default([]),
  }),
  places: z
    .record(z.string(), placeSchema)
    .refine((places) => Object.keys(places).length <= 12)
    .default({}),
  date: z.string().refine(isCalendarDate).optional().catch(undefined),
  weather: weatherSchema.optional(),
  country_code: z.string().max(3).optional(),
}).transform((shared, ctx) => {
  const { passed, issues } = shared.check;
  const failed = issues.some((issue) => issue.severity === "error");
  if (shared.v !== 1 && passed === undefined) {
    ctx.addIssue({ code: "custom", message: "check.passed is required" });
    return z.NEVER;
  }
  const { total_cost, total_minutes } = totalsOf(shared.plan, shared.check.total_minutes);
  if (!Number.isFinite(total_cost)) {
    ctx.addIssue({ code: "custom", message: "costs are out of range" });
    return z.NEVER;
  }
  return { ...shared, check: { total_cost, total_minutes, passed: shared.v === 1 ? !failed : Boolean(passed) && !failed, issues: [] } };
});

/** The trip to the first stop can add to the length; no real first trip is longer than this. */
const MAX_FIRST_LEG_MINUTES = 180;

/**
 * Totals worked out from the stops, so a crafted link can't show a made-up price. The length keeps the
 * sender's trip to the first stop, which the link can't recompute, but only inside a believable range.
 */
function totalsOf(plan: z.output<typeof planSchema>, claimedMinutes: number): { total_cost: number; total_minutes: number } {
  const total_cost = plan.stops.reduce((sum, stop) => sum + stop.estimated_cost, plan.travel_cost);
  const span = Math.max(0, clockMinutes(plan.stops[plan.stops.length - 1].end) - clockMinutes(plan.stops[0].start));
  const claimed = Number.isFinite(claimedMinutes) ? Math.round(claimedMinutes) : span;
  return { total_cost, total_minutes: Math.min(span + MAX_FIRST_LEG_MINUTES, Math.max(span, claimed)) };
}

export type SharedPlan = z.output<typeof sharedPlanSchema>;

interface ShareInput {
  result: PlanEvent;
  budget: number;
  people: number;
  city?: string;
}

export function encodeShare({ result, budget, people, city }: ShareInput): string | undefined {
  const stopIds = new Set(result.plan.stops.flatMap((stop) => (stop.place_id ? [stop.place_id] : [])));
  const places = Object.fromEntries(
    Object.entries(result.places)
      .filter(([id]) => stopIds.has(id))
      .map(([id, { name, category, lat, lon, distance_km, address, details }]) => [
        id,
        { id, name, category, lat, lon, distance_km, address, details },
      ]),
  );
  const payload: SharedPlan = {
    v: SHARE_VERSION,
    city,
    budget,
    people,
    plan: result.plan,
    check: { ...result.check, issues: [] },
    places,
    date: result.date,
    weather: result.weather,
    country_code: result.country_code ?? result.start?.country_code,
  };
  const parsed = sharedPlanSchema.safeParse(payload);
  if (!parsed.success) return undefined;
  const encoded = compressToEncodedURIComponent(JSON.stringify({ ...parsed.data, v: SHARE_VERSION }));
  return encoded.length <= MAX_SHARE_LENGTH ? encoded : undefined;
}

function decode(encoded: string | undefined | null): SharedPlan | undefined {
  if (!encoded || encoded.length > MAX_SHARE_LENGTH) return undefined;
  try {
    const json = inflateShare(encoded, MAX_JSON_LENGTH);
    if (!json) return undefined;
    const parsed = sharedPlanSchema.safeParse(JSON.parse(json));
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
}

/** Decodes once per request, so the page and its metadata share the work. */
export const decodeShare = cache(decode);

export function sharedResult(shared: SharedPlan): PlanEvent {
  return {
    type: "plan",
    plan: shared.plan,
    check: shared.check,
    places: shared.places,
    date: shared.date,
    weather: shared.weather,
    country_code: shared.country_code,
  };
}

/** "Sat 13 Dec" from a forecast date, or undefined when there is none. */
export function dayLabel(date?: string): string | undefined {
  if (!date || !isCalendarDate(date)) return undefined;
  return new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(
    new Date(`${date}T12:00:00Z`),
  ).replace(",", "");
}

interface MessageInput {
  headline: string;
  perPerson: number;
  people: number;
  countryCode?: string;
  date?: string;
}

/** The line people read in the chat before they tap: what, for how many, and what it costs each. */
export function shareMessage({ headline, perPerson, people, countryCode, date }: MessageInput): string {
  const day = dayLabel(date) ?? "Day";
  const group = people > 1 ? ` for ${people}` : "";
  const each = people > 1 ? " each" : "";
  return `${headline}\n${day} plan${group}: ${money(perPerson, countryCode)}${each}`;
}

export function whatsappLink(message: string, url: string): string {
  return `https://wa.me/?text=${encodeURIComponent(`${message}\n${url}`)}`;
}
