import "./zod-setup";
import { z } from "zod";
import { DIETS } from "./diet";
import { MAX_EXCLUDED_PLACES, PLACE_ID } from "./refine";
import { isCalendarDate, isTimeZone } from "./plan-day";
import { parseDuration } from "./time";

export const MAX_PEOPLE = 20;
export const MAX_SHOWN_ISSUES = 20;
export const MIN_AVAILABLE_MINUTES = 30;
export const MAX_AVAILABLE_MINUTES = 14 * 60;

/** Group size from what someone typed: a whole number from 1 to MAX_PEOPLE, else 1. */
export function parsePeople(text: string): number {
  const count = Math.round(Number(text));
  return text.trim() && Number.isFinite(count) && count >= 1 ? Math.min(count, MAX_PEOPLE) : 1;
}
const BAD_LOCATION = "Your location must be valid coordinates.";

export const preferencesSchema = z.object({
  city: z.string().trim().min(1, "Tell us which city you're in.").max(100, "Keep the city name short."),
  budget: z.number().positive("Budget must be more than zero.").max(10_000_000, "That budget is too large."),
  people: z
    .number()
    .int("Count people in whole numbers.")
    .min(1, "Plan for at least one person.")
    .max(MAX_PEOPLE, `Plan for ${MAX_PEOPLE} people or fewer.`)
    .default(1),
  available_time: z
    .string()
    .trim()
    .max(40, "Say how long you're free, e.g. '4 hours'.")
    .refine((text) => parseDuration(text) !== null, "Say how long you're free, e.g. '4 hours'.")
    .refine((text) => (parseDuration(text) ?? 0) <= MAX_AVAILABLE_MINUTES, "Plan for 14 hours or less.")
    .refine((text) => (parseDuration(text) ?? MIN_AVAILABLE_MINUTES) >= MIN_AVAILABLE_MINUTES, "Plan for at least 30 minutes."),
  mood: z.string().trim().max(300, "Keep the mood under 300 characters.").default(""),
  interests: z.array(z.string().trim().min(1).max(60, "Keep each interest short.")).max(12, "Pick 12 interests or fewer.").default([]),
  constraints: z.array(z.string().trim().min(1).max(120, "Keep each constraint short.")).max(12, "List 12 constraints or fewer.").default([]),
  diet: z.enum(DIETS, "Pick a diet from the list.").optional(),
  start_time: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Give the start time as HH:MM, e.g. 10:00.")
    .optional()
    .or(z.literal("").transform(() => undefined)),
  area: z
    .string()
    .trim()
    .min(1)
    .max(120, "Keep the area short, e.g. 'Sector 57'.")
    .optional()
    .or(z.literal("").transform(() => undefined)),
  date: z
    .string()
    .refine(isCalendarDate, "Pick a real day, e.g. 2026-12-20.")
    .optional()
    .or(z.literal("").transform(() => undefined)),
  timezone: z
    .string()
    .refine((zone) => zone.length <= 64 && isTimeZone(zone), "That time zone isn't recognised.")
    .optional(),
  origin: z
    .object({
      lat: z.number().min(-90, BAD_LOCATION).max(90, BAD_LOCATION),
      lon: z.number().min(-180, BAD_LOCATION).max(180, BAD_LOCATION),
    })
    .optional(),
});
export type Preferences = z.infer<typeof preferencesSchema>;

const isBarePreferences = (body: unknown) => typeof body === "object" && body !== null && !("preferences" in body);

export const planRequestSchema = z.preprocess(
  (body) => (isBarePreferences(body) ? { preferences: body } : body),
  z.object({
    preferences: preferencesSchema,
    exclude_place_ids: z
      .array(z.string().regex(PLACE_ID, "That place can't be swapped out."))
      .max(MAX_EXCLUDED_PLACES, "Too many places to swap out.")
      .default([]),
    clarifications: z.array(z.object({ question: z.string().transform((question) => question.slice(0, 300)), answer: z.string().trim().min(1).max(600, "Keep each answer under 600 characters.") })).max(6).default([]),
  }),
);
export type PlanRequest = z.infer<typeof planRequestSchema>;

const clockTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use 24h HH:MM");

export const planSchema = z.object({
  headline: z.string().describe("Catchy name for the whole day, e.g. 'Slow greens and filter coffee'"),
  summary: z.string().describe("Two sentences on why this plan fits the user's mood and constraints"),
  stops: z
    .array(
      z.object({
        place_id: z
          .string()
          .optional()
          .describe("id from search_places; omit only for a generic idea when no venue was found"),
        title: z.string().describe("What to do, e.g. 'Slow breakfast at Vidyarthi Bhavan'"),
        start: clockTime,
        end: clockTime,
        estimated_cost: z.number().min(0).describe("Spend at this stop per person, local currency"),
        cost_breakdown: z
          .array(
            z.object({
              item: z.string().describe("Specific dish, drink, ticket or activity"),
              amount: z.number().min(0).describe("Estimated cost in local currency"),
            }),
          )
          .default([])
          .describe("Itemized estimate adding up to estimated_cost (empty only when free)"),
        must_try: z.array(z.string()).default([]).describe("Specific dishes, drinks, or signature highlights to try here"),
        famous_for: z.string().optional().describe("What locals and reviews praise most about this place"),
        why: z.string().describe("Why this stop fits the user's mood, interests and constraints"),
      }),
    )
    .min(1),
  travel_cost: z.number().min(0).describe("Estimated local transport cost per person"),
  travel_breakdown: z.string().optional().describe("How travel_cost was estimated, e.g. '2 short auto/metro rides (~3 km total)'"),
  budget_note: z.string().optional().describe("Short honest note explaining how costs were estimated from local prices"),
  tradeoffs: z.array(z.string()).describe("Honest trade-offs, e.g. slightly over budget but calmer"),
  backup_plan: z.string().describe("What to do if it rains or a place is closed"),
});
export type Plan = z.infer<typeof planSchema>;

export interface Place {
  id: string;
  name: string;
  category: string;
  lat: number;
  lon: number;
  distance_km: number;
  address?: string;
  bounds?: Bounds;
  details: Record<string, string>;
}

export interface Bounds {
  south: number;
  north: number;
  west: number;
  east: number;
}

export interface StartPoint {
  label: string;
  lat: number;
  lon: number;
  country_code?: string;
}

export interface Issue {
  severity: "error" | "warning";
  message: string;
}

export interface PlanCheck {
  total_cost: number;
  total_minutes: number;
  passed: boolean;
  issues: Issue[];
}
