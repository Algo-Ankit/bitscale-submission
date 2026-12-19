import "../zod-setup";
import { z } from "zod";
import { describeLocation, findArea } from "../data/area";
import { type City, findCities } from "../data/cities";
import { searchNearbyFirst } from "../data/places";
import { fetchGoogleDirectionsLegs, type GoogleTrafficLeg, type LiveHopMemo } from "../data/route";
import { dayWeather, type Weather } from "../data/weather";
import { type Place, type PlanCheck, type PlanRequest, planSchema, type StartPoint } from "../domain";
import { errorMessage } from "../errors";
import type { LookupCache, LookupKind } from "../lookup-cache";
import { type PlanDay, zonedUnix } from "../plan-day";
import { type ClusterHop, clusterPlaces, extractExcludedNames, rainChanceAt } from "../intelligence/cluster-places";
import { travelOptions } from "../intelligence/travel-modes";
import { moodForStopCount, toPlanCheck, validatePlan } from "../validate-plan";
import { weatherAdvice } from "../weather-advice";
import type { AgentEvent } from "./events";
import type { ToolCall, ToolSpec } from "./llm";

export interface AgentContext {
  request: PlanRequest;
  availableMinutes: number;
  day: PlanDay;
  places: Map<string, Place>;
  placeQueries?: Map<string, Set<string>>;
  rejections: number;
  weather?: Weather;
  start?: StartPoint;
  countryCode?: string;
  fetchFn: typeof fetch;
  cache?: LookupCache;
  lookedUp?: string[];
  liveHops?: LiveHopMemo;
  clearCityLeader?: City;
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
const ADJUSTING = "Checked the draft, adjusting a few details";

const coordinates = { lat: z.number().min(-90).max(90), lon: z.number().min(-180).max(180) };

const findCity = defineTool(
  "find_city",
  "Look up a city by name. Returns up to 3 candidates with coordinates, largest places first.",
  z.object({ city: z.string() }),
  async ({ city }, ctx) => {
    ctx.clearCityLeader = undefined;
    const found = await lookup(ctx, "city", [city], (fetchFn) => findCities(city, fetchFn));
    if (found[0]?.country_code) ctx.countryCode = found[0].country_code;
    ctx.clearCityLeader = found.length === 1 || found[0]?.largest ? found[0] : undefined;
    const cities = found.map(({ name, label, lat, lon, country_code }) => ({ name, label, lat, lon, ...(country_code && { country_code }) }));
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
  "Get the planned day's hourly forecast, sunset time and advice on what the weather suits.",
  z.object(coordinates),
  async ({ lat, lon }, ctx) => {
    const point = { lat: round(lat, WEATHER_DECIMALS), lon: round(lon, WEATHER_DECIMALS) };
    const read = (fetchFn: typeof fetch) => dayWeather({ ...point, date: ctx.day.date }, fetchFn);
    const weather = ctx.request.preferences.origin ? await read(ctx.fetchFn) : await lookup(ctx, "weather", [ctx.day.date, point.lat, point.lon], read);
    ctx.weather = weather;
    return {
      output: { ...weather, advice: weatherAdvice(weather) },
      ok: true,
      summary: `${ctx.day.name} ${weather.date}: ${weather.conditions}, ${weather.low_c}-${weather.high_c}°C, ${weather.rain_chance_pct}% rain, sunset ${weather.sunset}`,
    };
  },
);

const searchPlacesTool = defineTool(
  "search_places",
  "Find real places of one kind near the coordinates, from OpenStreetMap: the closest 2 km first, widening to radius_km (default 6) only when little is nearby. Big parks rank above pocket parks.",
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
    const near = { lat: round(lat, PLACE_DECIMALS), lon: round(lon, PLACE_DECIMALS) };
    const search = (fetchFn: typeof fetch) => searchNearbyFirst({ query, near, radiusKm: radius_km }, fetchFn);
    const places = ctx.request.preferences.origin
      ? await search(ctx.fetchFn)
      : await lookup(ctx, "places", [query, near.lat, near.lon, radius_km ?? "default"], search);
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
  "Cluster discovered places into walkable neighborhood pockets (DBSCAN), score by interest coverage, venue prominence, compactness, constraints and weather, find the shortest non-backtracking stop order (TSP), and estimate walking vs traffic-adjusted ride times for the planned day.",
  z.object({
    depart_at: z
      .string()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
      .optional()
      .describe("Planned start time HH:MM for traffic estimation on the planned day, e.g. '10:00'"),
  }),
  async ({ depart_at }, ctx) => {
    const departAt = depart_at ?? startTimeFor(ctx) ?? ctx.day.earliestStart ?? "11:00";
    const clusters = clusterPlaces({
      day: ctx.day.weekday,
      places: ctx.places.values(),
      placeQueries: ctx.placeQueries ?? new Map(),
      constraints: ctx.request.preferences.constraints,
      weather: ctx.weather?.hours,
      departAt,
      excludeNames: extractExcludedNames(ctx.request.clarifications),
      excludeIds: ctx.request.exclude_place_ids,
      diet: ctx.request.preferences.diet,
      origin: ctx.start,
      countryCode: ctx.countryCode,
    });

    const apiKey = process.env.GOOGLE_MAPS_API_KEY;
    const top = clusters[0];
    if (apiKey && top && top.recommended_order.length >= 2) {
      const stops = top.recommended_order
        .map((s) => ctx.places.get(s.id))
        .filter((p): p is Place => Boolean(p));
      const departUnix = zonedUnix(ctx.day.date, departAt, ctx.day.timezone);
      const liveLegs = Number.isFinite(departUnix)
        ? await fetchGoogleDirectionsLegs(stops, Math.max(departUnix, Math.floor(Date.now() / 1000) + 60), apiKey, ctx.fetchFn, (ctx.liveHops ??= new Map()))
        : null;
      if (liveLegs && liveLegs.length === top.hops.length) {
        top.hops = top.hops.map((hop, i) =>
          withLiveTraffic(hop, liveLegs[i], departAt, ctx.day, ctx.countryCode, rainChanceAt(ctx.weather?.hours ?? [], departAt)),
        );
      }
    }

    const summary =
      clusters.length === 0
        ? "No places to cluster yet"
        : `Ranked ${clusters.length} neighborhood pocket${clusters.length === 1 ? "" : "s"} (top: ${clusters[0].label}, ${clusters[0].total_route_km} km route)`;
    return { output: { depart_at: departAt, clusters }, ok: clusters.length > 0, summary };
  },
);

export function withLiveTraffic(
  hop: ClusterHop,
  live: GoogleTrafficLeg,
  departAt: string,
  day: PlanDay,
  countryCode?: string,
  rainChancePct = 0,
): ClusterHop {
  const km = live.km || hop.km;
  const { options, traffic } = travelOptions({
    day: day.weekday,
    km,
    departAt,
    baseDriveMinutes: live.durationMinutes,
    liveTrafficRatio: live.trafficMinutes === undefined ? undefined : live.trafficMinutes / Math.max(1, live.durationMinutes),
    rainChancePct,
    walkMinutes: hop.options.find((option) => option.mode === "walk")?.minutes,
    countryCode,
  });
  return { ...hop, km, options, traffic: traffic.level, traffic_label: traffic.label };
}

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
      startTime: startTimeFor(ctx),
      weather: ctx.weather?.hours,
      origin: ctx.start,
      day: ctx.day.weekday,
      notBefore: ctx.day.earliestStart,
      diet: ctx.request.preferences.diet,
      excludedPlaceIds: new Set(ctx.request.exclude_place_ids),
    });
    const errors = check.issues.filter((issue) => issue.severity === "error");
    if (errors.length > 0 && ctx.rejections < MAX_REJECTIONS) {
      ctx.rejections++;
      return { output: { accepted: false, issues: errors.map((issue) => issue.message) }, ok: true, summary: ADJUSTING };
    }
    const places = Object.fromEntries(
      plan.stops.flatMap((stop) => {
        const place = stop.place_id && ctx.places.get(stop.place_id);
        return place ? [[place.id, place]] : [];
      }),
    );
    const shown = toPlanCheck(check);
    return {
      output: { accepted: shown.passed },
      ok: shown.passed,
      summary: shown.passed
        ? `Plan accepted: ${check.total_cost} total, ${check.total_minutes} min`
        : `Plan finished with ${problemCount(shown)} it couldn't fix`,
      final: {
        type: "plan",
        plan,
        check: shown,
        places,
        date: ctx.day.date,
        weather: ctx.weather,
        ...(ctx.start && { start: ctx.start }),
        ...(ctx.countryCode && { country_code: ctx.countryCode }),
      },
    };
  },
);

function problemCount(check: PlanCheck): string {
  const count = check.issues.filter((issue) => issue.severity === "error").length;
  return `${count} ${count === 1 ? "problem" : "problems"}`;
}

const tools = [findCity, getWeather, searchPlacesTool, rankNeighborhoods, submitPlan, askUser];

export function startTimeFor({ request, day }: Pick<AgentContext, "request" | "day">): string | undefined {
  const wanted = request.preferences.start_time;
  return wanted && day.earliestStart && wanted < day.earliestStart ? day.earliestStart : wanted;
}

export const toolSpecs: ToolSpec[] = tools.map((tool) => tool.spec);

export async function locateStart(ctx: AgentContext): Promise<ToolOutcome> {
  const { city, area, origin } = ctx.request.preferences;
  const found = origin
    ? await describeLocation(origin, ctx.fetchFn)
    : area
      ? await lookup(ctx, "area", [area, city], (fetchFn) => findArea(area, city, fetchFn))
      : undefined;
  if (!found) return failure(`Couldn't find "${area}" in ${city}; planning around the city centre`);
  ctx.start = found;
  ctx.countryCode ??= found.country_code;
  return { output: { start: found }, ok: true, summary: `Starting from ${found.label}` };
}

export async function runTool(call: ToolCall, ctx: AgentContext): Promise<ToolOutcome> {
  const tool = tools.find((t) => t.spec.name === call.name);
  if (!tool) return failure(`Unknown tool "${call.name}".`);
  try {
    return await tool.run(call.args, ctx);
  } catch (error) {
    const outcome = failure(error instanceof z.ZodError ? `Invalid arguments: ${z.prettifyError(error)}` : errorMessage(error));
    return call.name === submitPlan.spec.name ? { ...outcome, ok: true, summary: ADJUSTING } : outcome;
  }
}

const WEATHER_DECIMALS = 2;
const PLACE_DECIMALS = 4;

const round = (value: number, decimals: number) => Math.round(value * 10 ** decimals) / 10 ** decimals;

function lookup<T>(ctx: AgentContext, kind: LookupKind, parts: (string | number)[], load: (fetchFn: typeof fetch) => Promise<T>): Promise<T> {
  if (!ctx.cache) return load(ctx.fetchFn);
  let complete = true;
  const watched: typeof fetch = (input, init) =>
    ctx.fetchFn(input, init).then(
      (response) => {
        if (!response.ok) complete = false;
        const json = response.json.bind(response);
        response.json = () =>
          json().catch((error: unknown) => {
            complete = false;
            throw error;
          });
        return response;
      },
      (error) => {
        complete = false;
        throw error;
      },
    );
  return ctx.cache.get(kind, parts, () => load(watched), () => complete);
}

function failure(message: string): ToolOutcome {
  return { output: { error: message }, ok: false, summary: message };
}
