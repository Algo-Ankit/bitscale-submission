import { z } from "zod";
import { findCities } from "../data/cities";
import { searchPlaces } from "../data/places";
import { fetchGoogleDirectionsLegs } from "../data/route";
import { saturdayWeather, type Weather } from "../data/weather";
import { type Place, type PlanRequest, planSchema } from "../domain";
import { errorMessage } from "../errors";
import { clusterPlaces, extractExcludedNames } from "../intelligence/cluster-places";
import { moodForStopCount, validatePlan } from "../validate-plan";
import { weatherAdvice } from "../weather-advice";
import type { AgentEvent } from "./events";
import type { ToolCall, ToolSpec } from "./llm";

export interface AgentContext {
  request: PlanRequest;
  availableMinutes: number;
  saturday: string;
  places: Map<string, Place>;
  placeQueries?: Map<string, Set<string>>;
  rejections: number;
  weather?: Weather;
  fetchFn: typeof fetch;
}

export interface ToolOutcome {
  output: unknown;
  ok: boolean;
  summary: string;
  final?: AgentEvent;
}

interface Tool {
  spec: ToolSpec;
  run(args: unknown, ctx: AgentContext): Promise<ToolOutcome>;
}

function defineTool<S extends z.ZodType>(
  name: string,
  description: string,
  schema: S,
  run: (args: z.infer<S>, ctx: AgentContext) => Promise<ToolOutcome> | ToolOutcome,
): Tool {
  return {
    spec: { name, description, parameters: z.toJSONSchema(schema) },
    run: async (args, ctx) => run(schema.parse(args), ctx),
  };
}

const askUser = defineTool(
  "ask_user",
  "Ask the user 1-2 short clarifying questions when the request is too vague to plan well. Ends this run.",
  z.object({ questions: z.array(z.string()).min(1).max(2) }),
  ({ questions }) => ({
    output: { asked: questions },
    ok: true,
    summary: `Asked the user ${questions.length} question${questions.length > 1 ? "s" : ""}`,
    final: { type: "clarify", questions },
  }),
);

const MAX_REJECTIONS = 3;

const coordinates = { lat: z.number(), lon: z.number() };

const findCity = defineTool(
  "find_city",
  "Look up a city by name. Returns up to 3 candidates with coordinates, largest places first.",
  z.object({ city: z.string() }),
  async ({ city }, ctx) => {
    const cities = await findCities(city, ctx.fetchFn);
    const summary =
      cities.length === 0
        ? `No city found for "${city}"`
        : cities.length === 1
          ? `Found ${cities[0].label}`
          : `Found ${cities[0].label} (${cities.length - 1} other match${cities.length > 2 ? "es" : ""})`;
    return { output: { cities }, ok: cities.length > 0, summary };
  },
);

const getWeather = defineTool(
  "get_weather",
  "Get the coming Saturday's hourly forecast, sunset time and advice on what the weather suits.",
  z.object(coordinates),
  async ({ lat, lon }, ctx) => {
    const weather = await saturdayWeather({ lat, lon, date: ctx.saturday }, ctx.fetchFn);
    ctx.weather = weather;
    return {
      output: { ...weather, advice: weatherAdvice(weather) },
      ok: true,
      summary: `Saturday ${weather.date}: ${weather.conditions}, ${weather.low_c}-${weather.high_c}°C, ${weather.rain_chance_pct}% rain, sunset ${weather.sunset}`,
    };
  },
);

const searchPlacesTool = defineTool(
  "search_places",
  "Find real places of one kind near the coordinates (default ~6 km; pass radius_km 1.5-2 around an anchor stop to keep the day walkable), nearest first, from OpenStreetMap.",
  z.object({
    query: z.string().describe('One or two words naming a kind of place, e.g. "vegetarian restaurant"'),
    ...coordinates,
    radius_km: z
      .number()
      .min(0.5)
      .max(10)
      .optional()
      .describe("Search radius in km; use 1.5-2 when searching around an already-chosen stop to keep the day walkable"),
  }),
  async ({ query, lat, lon, radius_km }, ctx) => {
    const places = await searchPlaces({ query, near: { lat, lon }, radiusKm: radius_km }, ctx.fetchFn);
    ctx.placeQueries ??= new Map();
    const normalizedQuery = query.trim().toLowerCase();
    for (const place of places) {
      ctx.places.set(place.id, place);
      const queries = ctx.placeQueries.get(place.id) ?? new Set<string>();
      queries.add(normalizedQuery);
      ctx.placeQueries.set(place.id, queries);
    }
    return { output: { places }, ok: true, summary: `${places.length} places for "${query}"` };
  },
);

const rankNeighborhoods = defineTool(
  "rank_neighborhoods",
  "Cluster discovered places into walkable neighborhood pockets (DBSCAN), score by interest coverage, venue prominence, compactness, constraints and weather, find the shortest non-backtracking stop order (TSP), and estimate Saturday walking vs traffic-adjusted ride times.",
  z.object({
    depart_at: z
      .string()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
      .optional()
      .describe("Planned start time HH:MM for Saturday traffic estimation, e.g. '10:00'"),
  }),
  async ({ depart_at }, ctx) => {
    const departAt = depart_at ?? ctx.request.preferences.start_time ?? "11:00";
    const clusters = clusterPlaces({
      places: ctx.places.values(),
      placeQueries: ctx.placeQueries ?? new Map(),
      constraints: ctx.request.preferences.constraints,
      weather: ctx.weather?.hours,
      departAt,
      excludeNames: extractExcludedNames(ctx.request.clarifications),
    });

    const apiKey = process.env.GOOGLE_MAPS_API_KEY;
    const top = clusters[0];
    if (apiKey && top && top.recommended_order.length >= 2) {
      const stops = top.recommended_order
        .map((s) => ctx.places.get(s.id))
        .filter((p): p is Place => Boolean(p));
      const departUnix = Math.floor(Date.parse(`${ctx.saturday}T${departAt}:00Z`) / 1000);
      const liveLegs = Number.isFinite(departUnix)
        ? await fetchGoogleDirectionsLegs(stops, Math.max(departUnix, Math.floor(Date.now() / 1000) + 60), apiKey, ctx.fetchFn)
        : null;
      if (liveLegs && liveLegs.length === top.hops.length) {
        top.hops = top.hops.map((hop, i) => {
          const live = liveLegs[i];
          const ratio = live.trafficMinutes / Math.max(1, live.durationMinutes);
          const traffic = ratio >= 1.35 ? "heavy" : ratio >= 1.15 ? "moderate" : "light";
          const traffic_label = traffic === "heavy" ? "Heavy traffic (live)" : traffic === "moderate" ? "Moderate traffic (live)" : "Light traffic (live)";
          return { ...hop, km: live.km || hop.km, ride_minutes: Math.max(5, live.trafficMinutes + 4), traffic, traffic_label };
        });
      }
    }

    const summary =
      clusters.length === 0
        ? "No places to cluster yet"
        : `Ranked ${clusters.length} neighborhood pocket${clusters.length === 1 ? "" : "s"} (top: ${clusters[0].label}, ${clusters[0].total_route_km} km route)`;
    return { output: { depart_at: departAt, clusters }, ok: clusters.length > 0, summary };
  },
);

const submitPlan = defineTool(
  "submit_plan",
  "Submit the finished plan. It is checked for budget, itemized cost breakdown, time, travel gaps, constraints and real places; fix any issues returned and resubmit.",
  planSchema,
  (plan, ctx) => {
    const check = validatePlan(plan, {
      budget: ctx.request.preferences.budget,
      availableMinutes: ctx.availableMinutes,
      places: ctx.places,
      constraints: ctx.request.preferences.constraints,
      mood: moodForStopCount(ctx.request.preferences.mood, ctx.request.clarifications),
      interests: ctx.request.preferences.interests,
      startTime: ctx.request.preferences.start_time,
      weather: ctx.weather?.hours,
    });
    const errors = check.issues.filter((issue) => issue.severity === "error").map((issue) => issue.message);
    if (errors.length > 0 && ctx.rejections < MAX_REJECTIONS) {
      ctx.rejections++;
      return { output: { accepted: false, issues: errors }, ok: false, summary: `Plan rejected: ${errors.join(" ")}` };
    }
    const places = Object.fromEntries(
      plan.stops.flatMap((stop) => {
        const place = stop.place_id && ctx.places.get(stop.place_id);
        return place ? [[place.id, place]] : [];
      }),
    );
    return {
      output: { accepted: true, check },
      ok: true,
      summary: `Plan accepted: ${check.total_cost} total, ${check.total_minutes} min`,
      final: { type: "plan", plan, check, places, weather: ctx.weather },
    };
  },
);

const tools = [findCity, getWeather, searchPlacesTool, rankNeighborhoods, submitPlan, askUser];

export const toolSpecs: ToolSpec[] = tools.map((tool) => tool.spec);

export async function runTool(call: ToolCall, ctx: AgentContext): Promise<ToolOutcome> {
  const tool = tools.find((t) => t.spec.name === call.name);
  if (!tool) return failure(`Unknown tool "${call.name}".`);
  try {
    return await tool.run(call.args, ctx);
  } catch (error) {
    return failure(error instanceof z.ZodError ? `Invalid arguments: ${z.prettifyError(error)}` : errorMessage(error));
  }
}

function failure(message: string): ToolOutcome {
  return { output: { error: message }, ok: false, summary: message };
}
