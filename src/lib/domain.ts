import { z } from "zod";
import { parseDuration } from "./time";

export const preferencesSchema = z.object({
  city: z.string().trim().min(1, "Tell us which city you're in."),
  budget: z.number().positive("Budget must be more than zero."),
  available_time: z
    .string()
    .trim()
    .refine((text) => parseDuration(text) !== null, "Say how long you're free, e.g. '4 hours'."),
  mood: z.string().trim().default(""),
  interests: z.array(z.string().trim().min(1)).default([]),
  constraints: z.array(z.string().trim().min(1)).default([]),
});
export type Preferences = z.infer<typeof preferencesSchema>;

const isBarePreferences = (body: unknown) => typeof body === "object" && body !== null && !("preferences" in body);

export const planRequestSchema = z.preprocess(
  (body) => (isBarePreferences(body) ? { preferences: body } : body),
  z.object({
    preferences: preferencesSchema,
    clarifications: z.array(z.object({ question: z.string(), answer: z.string().trim().min(1) })).max(6).default([]),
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
        estimated_cost: z.number().min(0).describe("Total spend at this stop for the user, local currency"),
        why: z.string().describe("Why this stop fits the user's mood, interests and constraints"),
      }),
    )
    .min(1),
  travel_cost: z.number().min(0).describe("Estimated total local transport cost"),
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
  details: Record<string, string>;
}

export interface Issue {
  severity: "error" | "warning";
  message: string;
}

export interface PlanCheck {
  total_cost: number;
  total_minutes: number;
  issues: Issue[];
}
