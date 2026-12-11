import { compressToEncodedURIComponent, decompressFromEncodedURIComponent } from "lz-string";
import { z } from "zod";
import type { AgentEvent } from "./agent/events";
import { MAX_PEOPLE, planSchema } from "./domain";

type PlanEvent = Extract<AgentEvent, { type: "plan" }>;

/**
 * A shared plan travels inside the link itself, so sharing needs no database and no sign-in.
 * Only what the read-only view needs goes in: the plan, its check, the places it stops at,
 * the forecast and the start point.
 */
const SHARE_VERSION = 1;

/** Links past this length get cut by some chat apps, so the encoder refuses to make one. */
export const MAX_SHARE_LENGTH = 12_000;

const placeSchema = z.object({
  id: z.string(),
  name: z.string(),
  category: z.string(),
  lat: z.number(),
  lon: z.number(),
  distance_km: z.number(),
  address: z.string().optional(),
  details: z.record(z.string(), z.string()).default({}),
});

const weatherSchema = z.object({
  date: z.string(),
  conditions: z.string(),
  high_c: z.number(),
  low_c: z.number(),
  rain_chance_pct: z.number(),
  sunrise: z.string(),
  sunset: z.string(),
  hours: z.array(z.object({ time: z.string(), conditions: z.string(), temp_c: z.number(), rain_chance_pct: z.number() })),
});

const sharedPlanSchema = z.object({
  v: z.literal(SHARE_VERSION),
  city: z.string().max(120).optional(),
  budget: z.number().positive(),
  people: z.number().int().min(1).max(MAX_PEOPLE).default(1),
  plan: planSchema,
  check: z.object({
    total_cost: z.number(),
    total_minutes: z.number(),
    issues: z.array(z.object({ severity: z.enum(["error", "warning"]), message: z.string() })).default([]),
  }),
  places: z.record(z.string(), placeSchema).default({}),
  weather: weatherSchema.optional(),
  start: z.object({ label: z.string(), lat: z.number(), lon: z.number(), country_code: z.string().optional() }).optional(),
  country_code: z.string().optional(),
});

export type SharedPlan = z.infer<typeof sharedPlanSchema>;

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
    check: result.check,
    places,
    weather: result.weather,
    start: result.start,
    country_code: result.country_code,
  };
  const encoded = compressToEncodedURIComponent(JSON.stringify(payload));
  return encoded.length <= MAX_SHARE_LENGTH ? encoded : undefined;
}

export function decodeShare(encoded: string | undefined | null): SharedPlan | undefined {
  if (!encoded || encoded.length > MAX_SHARE_LENGTH) return undefined;
  try {
    const json = decompressFromEncodedURIComponent(encoded);
    if (!json) return undefined;
    const parsed = sharedPlanSchema.safeParse(JSON.parse(json));
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
}

export function sharedResult(shared: SharedPlan): PlanEvent {
  return {
    type: "plan",
    plan: shared.plan,
    check: shared.check,
    places: shared.places,
    weather: shared.weather,
    start: shared.start,
    country_code: shared.country_code,
  };
}

export function whatsappLink(headline: string, url: string): string {
  return `https://wa.me/?text=${encodeURIComponent(`${headline}\n${url}`)}`;
}
