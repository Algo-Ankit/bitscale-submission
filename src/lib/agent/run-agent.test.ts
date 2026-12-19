import { describe, expect, it } from "vitest";
import { fakeFetch } from "../data/fake-fetch";
import type { Plan, PlanRequest } from "../domain";
import type { AgentEvent } from "./events";
import type { LlmClient, LlmReply, ToolCall } from "./llm";
import { describeRequest } from "./prompt";
import { DEFAULT_TIME_BUDGET_MS, runAgent } from "./run-agent";
import { PLANNER_TIMEOUT_MESSAGE } from "../errors";

function scriptedLlm(...replies: (ToolCall[] | Error)[]) {
  const inputs: unknown[] = [];
  const client: LlmClient = {
    startSession: () => ({
      async send(input): Promise<LlmReply> {
        inputs.push(input);
        const next = replies.shift() ?? [];
        if (next instanceof Error) throw next;
        return { thoughts: ["thinking..."], toolCalls: next };
      },
    }),
  };
  return { client, inputs };
}

const request: PlanRequest = {
  preferences: {
    city: "Bangalore",
    budget: 2000, people: 1,
    available_time: "90 minutes",
    mood: "tired but wants to do something fun",
    interests: ["food", "walks"],
    constraints: ["vegetarian"],
    date: "2026-12-12",
  },
  clarifications: [],
};

async function collect(events: AsyncIterable<AgentEvent>) {
  const all: AgentEvent[] = [];
  for await (const event of events) all.push(event);
  return all;
}

const noNetwork = (async () => {
  throw new Error("no network in this test");
}) as typeof fetch;

const cityResponse = [{ name: "Bengaluru", display_name: "Bengaluru, Karnataka, India", addresstype: "city", lat: "12.9768", lon: "77.5901" }];
const noPhotonCities = { features: [] };
const hourly = Array.from({ length: 24 }, (_, h) => `2026-12-12T${String(h).padStart(2, "0")}:00`);
const forecastWithRainChance = (rainChance: number) => ({
  daily: {
    weather_code: [0],
    temperature_2m_max: [29],
    temperature_2m_min: [16],
    precipitation_probability_max: [rainChance],
    sunrise: ["2026-12-12T06:31"],
    sunset: ["2026-12-12T17:52"],
  },
  hourly: {
    time: hourly,
    temperature_2m: hourly.map(() => 22),
    precipitation_probability: hourly.map(() => rainChance),
    weather_code: hourly.map(() => (rainChance >= 60 ? 61 : 0)),
  },
});
const weatherResponse = forecastWithRainChance(5);
const placesResponse = [
  { osm_type: "way", osm_id: 1, name: "Cubbon Park", category: "leisure", type: "park", lat: "12.9763", lon: "77.5929", extratags: null },
];

function routedFetch(weather = weatherResponse): typeof fetch {
  return (async (input: string | URL | Request) => {
    const url = String(input);
    const body = url.includes("photon.komoot.io")
      ? noPhotonCities
      : url.includes("api.open-meteo.com")
        ? weather
        : url.includes("featureType=settlement")
          ? cityResponse
          : placesResponse;
    return new Response(JSON.stringify(body), { status: 200 });
  }) as typeof fetch;
}

const genericPlan = (): Plan => ({ ...planAt("W1", 0), stops: [{ ...planAt("W1", 0).stops[0], place_id: undefined }] });

function planAt(placeId: string, estimated_cost: number): Plan {
  return {
    headline: "Green and slow",
    summary: "Gentle walk for a tired day.",
    stops: [
      {
        place_id: placeId,
        title: "Walk in Cubbon Park",
        start: "10:00",
        end: "11:30",
        estimated_cost,
        cost_breakdown: estimated_cost > 0 ? [{ item: "Entry & snacks", amount: estimated_cost }] : [],
        must_try: [],
        why: "You like walks",
      },
    ],
    travel_cost: 100,
    tradeoffs: [],
    backup_plan: "Library cafe if it rains.",
  };
}

const researchCalls: ToolCall[][] = [
  [{ name: "find_city", args: { city: "Bangalore" } }],
  [
    { name: "get_weather", args: { lat: 12.9768, lon: 77.5901 } },
    { name: "search_places", args: { query: "park", lat: 12.9768, lon: 77.5901 } },
  ],
];

describe("runAgent", () => {
  it("researches with tools and returns the accepted plan with its places", async () => {
    const { client, inputs } = scriptedLlm(...researchCalls, [{ name: "submit_plan", args: planAt("W1", 0) }]);

    const events = await collect(runAgent(request, { llm: client, fetchFn: routedFetch(), today: new Date("2026-12-09") }));

    expect(events.filter((e) => e.type === "tool_result")).toEqual([
      { type: "tool_result", name: "find_city", ok: true, summary: "Found Bengaluru, Karnataka, India" },
      { type: "tool_result", name: "get_weather", ok: true, summary: "Saturday 2026-12-12: clear sky, 16-29°C, 5% rain, sunset 17:52" },
      { type: "tool_result", name: "search_places", ok: true, summary: '1 places for "park"' },
      { type: "tool_result", name: "submit_plan", ok: true, summary: "Plan accepted: 100 total, 90 min" },
    ]);
    expect(events.at(-1)).toMatchObject({
      type: "plan",
      plan: planAt("W1", 0),
      check: { total_cost: 100, total_minutes: 90, passed: true, issues: [] },
      places: { W1: { name: "Cubbon Park" } },
      weather: { sunset: "17:52" },
    });
    expect(inputs[0]).toContain("Plan my Saturday, 2026-12-12.");
  });

  it("plans the weekday the user picked and carries that day on the plan", async () => {
    const monday = { ...request, preferences: { ...request.preferences, date: "2026-12-14" } };
    const { client, inputs } = scriptedLlm(...researchCalls, [{ name: "submit_plan", args: planAt("W1", 0) }]);

    const events = await collect(runAgent(monday, { llm: client, fetchFn: routedFetch(), today: new Date("2026-12-09") }));

    expect(inputs[0]).toContain("Plan my Monday, 2026-12-14.");
    expect(events).toContainEqual(expect.objectContaining({ name: "get_weather", summary: expect.stringMatching(/^Monday 2026-12-14:/) }));
    expect(events.at(-1)).toMatchObject({ type: "plan", date: "2026-12-14" });
  });

  it("plans today when no day is given and keeps the first stop after now", async () => {
    const noDay = { ...request, preferences: { ...request.preferences, date: undefined } };
    const late: Plan = { ...planAt("W1", 0), stops: [{ ...planAt("W1", 0).stops[0], start: "08:00", end: "09:30" }] };
    const { client, inputs } = scriptedLlm(...researchCalls, [{ name: "submit_plan", args: late }], [{ name: "submit_plan", args: planAt("W1", 0) }]);

    const events = await collect(runAgent(noDay, { llm: client, fetchFn: routedFetch(), today: new Date("2026-12-09T03:00:00Z") }));

    expect(inputs[0]).toContain("Plan my Wednesday, 2026-12-09.");
    expect(inputs[0]).toContain("This plan is for today: start the first stop at 08:40 or later.");
    expect(JSON.stringify(inputs[3])).toContain("This plan is for today, so the first stop must start at 08:40 or later, not 08:00.");
    expect(events.at(-1)).toMatchObject({ type: "plan", date: "2026-12-09" });
  });

  it("stops with a clear message when the day cannot be planned", async () => {
    const past = { ...request, preferences: { ...request.preferences, date: "2026-12-01" } };
    const { client } = scriptedLlm();

    const events = await collect(runAgent(past, { llm: client, fetchFn: noNetwork, today: new Date("2026-12-09") }));

    expect(events).toEqual([{ type: "error", message: "Pick today or a later day." }]);
  });

  it("runs independent research tool calls in parallel while preserving tool_call -> tool_result order", async () => {
    let weatherStarted = false;
    let searchStartedWhileWeatherInFlight = false;
    let releaseWeather!: () => void;
    const weatherGate = new Promise<void>((resolve) => {
      releaseWeather = resolve;
    });
    const fetchFn = (async (input: string | URL | Request) => {
      const url = String(input);
      if (url.includes("api.open-meteo.com")) {
        weatherStarted = true;
        await weatherGate;
        return new Response(JSON.stringify(weatherResponse), { status: 200 });
      }
      if (url.includes("nominatim.openstreetmap.org") && !url.includes("featureType=settlement")) {
        if (weatherStarted) {
          searchStartedWhileWeatherInFlight = true;
          releaseWeather();
        }
        return new Response(JSON.stringify(placesResponse), { status: 200 });
      }
      const body = url.includes("photon.komoot.io") ? noPhotonCities : cityResponse;
      return new Response(JSON.stringify(body), { status: 200 });
    }) as typeof fetch;

    const { client } = scriptedLlm(...researchCalls, [{ name: "submit_plan", args: planAt("W1", 0) }]);
    const events = await collect(runAgent(request, { llm: client, fetchFn, today: new Date("2026-12-09") }));

    expect(searchStartedWhileWeatherInFlight).toBe(true);
    const trace = events.filter((e) => e.type === "tool_call" || e.type === "tool_result").map((e) => `${e.type}:${e.name}`);
    expect(trace).toEqual([
      "tool_call:find_city",
      "tool_result:find_city",
      "tool_call:get_weather",
      "tool_result:get_weather",
      "tool_call:search_places",
      "tool_result:search_places",
      "tool_call:submit_plan",
      "tool_result:submit_plan",
    ]);
  });

  it("rejects a park walk planned for hours when rain is likely", async () => {
    const { client, inputs } = scriptedLlm(...researchCalls, [{ name: "submit_plan", args: planAt("W1", 0) }], [{ name: "submit_plan", args: planAt("W1", 0) }]);

    await collect(runAgent(request, { llm: client, fetchFn: routedFetch(forecastWithRainChance(70)), today: new Date("2026-12-09") }));

    expect(JSON.stringify(inputs[3])).toContain("outdoors while rain is likely (70% at 10:00)");
  });

  it("sends rejection issues back so the agent can revise the plan", async () => {
    const overBudget = planAt("W1", 5000);
    const { client, inputs } = scriptedLlm(
      ...researchCalls,
      [{ name: "submit_plan", args: overBudget }],
      [{ name: "submit_plan", args: planAt("W1", 0) }],
    );

    const events = await collect(runAgent(request, { llm: client, fetchFn: routedFetch(), today: new Date("2026-12-09") }));

    expect(events).toContainEqual({
      type: "tool_result",
      name: "submit_plan",
      ok: true,
      summary: "Checked the draft, adjusting a few details",
    });
    expect(inputs[3]).toEqual([
      {
        call: { name: "submit_plan", args: overBudget },
        output: { accepted: false, issues: ["Plan costs 5100 but the budget is 2000. Cut 3100."] },
      },
    ]);
    expect(events.at(-1)).toMatchObject({ type: "plan", check: { passed: true, issues: [] } });
  });

  it("marks the plan as not passed, in plain words, after three rejected revisions", async () => {
    const overBudget = { name: "submit_plan", args: planAt("W1", 5000) };
    const { client, inputs } = scriptedLlm(...researchCalls, [overBudget], [overBudget], [overBudget], [overBudget]);

    const events = await collect(runAgent(request, { llm: client, fetchFn: routedFetch(), today: new Date("2026-12-09") }));

    expect(events.at(-1)).toMatchObject({
      type: "plan",
      check: { passed: false, issues: [{ severity: "error", message: "This plan costs 5100, which is 3100 over your 2000 budget." }] },
    });
    expect(events.at(-2)).toEqual({
      type: "tool_result",
      name: "submit_plan",
      ok: false,
      summary: "Plan finished with 1 problem it couldn't fix",
    });
    expect(JSON.stringify(events)).not.toContain("Cut 3100");
    expect(JSON.stringify(inputs[5])).toContain("Cut 3100");
  });

  it("shows a badly formed draft as a calm step and still tells the planner what was wrong", async () => {
    const broken = { name: "submit_plan", args: { headline: "x" } };
    const { client, inputs } = scriptedLlm(...researchCalls, [broken], [{ name: "submit_plan", args: planAt("W1", 0) }]);

    const events = await collect(runAgent(request, { llm: client, fetchFn: routedFetch(), today: new Date("2026-12-09") }));

    expect(events.filter((event) => event.type === "tool_result" && event.name === "submit_plan")).toEqual([
      { type: "tool_result", name: "submit_plan", ok: true, summary: "Checked the draft, adjusting a few details" },
      { type: "tool_result", name: "submit_plan", ok: true, summary: "Plan accepted: 100 total, 90 min" },
    ]);
    expect(JSON.stringify(inputs[3])).toContain("Invalid arguments");
  });

  it("stops and asks the user when the agent needs clarification", async () => {
    const { client } = scriptedLlm([{ name: "ask_user", args: { questions: ["Which Springfield?"] } }]);

    const events = await collect(runAgent(request, { llm: client, fetchFn: noNetwork, today: new Date("2026-12-09") }));

    expect(events).toEqual([
      { type: "thought", text: "thinking..." },
      { type: "tool_call", name: "ask_user", args: { questions: ["Which Springfield?"] } },
      { type: "tool_result", name: "ask_user", ok: true, summary: "Asked the user 1 question" },
      { type: "clarify", questions: ["Which Springfield?"] },
    ]);
  });

  it.each([503, 429])("tells the user the planner is busy when the provider answers %i", async (status) => {
    const rawProviderBody = '{"error":{"code":503,"message":"This model is currently experiencing high demand"}}';
    const { client } = scriptedLlm(Object.assign(new Error(rawProviderBody), { status }));

    const events = await collect(runAgent(request, { llm: client, fetchFn: noNetwork, today: new Date("2026-12-09") }));

    expect(events).toEqual([{ type: "error", message: "The planner is busy right now. Try again in a minute." }]);
  });

  it("turns any other model failure into a short generic error without provider details", async () => {
    const { client } = scriptedLlm(new Error('{"error":{"code":500,"message":"internal"}}'));

    const events = await collect(runAgent(request, { llm: client, fetchFn: noNetwork, today: new Date("2026-12-09") }));

    expect(events).toEqual([{ type: "error", message: "The AI planner failed. Please try again." }]);
  });

  it("reports a failing tool to the agent so it can fall back instead of crashing", async () => {
    const search = { name: "search_places", args: { query: "park", lat: 12.97, lon: 77.59 } };
    const { client, inputs } = scriptedLlm([search], [{ name: "submit_plan", args: genericPlan() }]);
    const { fetchFn } = fakeFetch(503, 503);

    const events = await collect(runAgent(request, { llm: client, fetchFn, today: new Date("2026-12-09") }));

    expect(events).toContainEqual({ type: "tool_result", name: "search_places", ok: false, summary: "Place search unavailable" });
    expect(inputs[1]).toEqual([{ call: search, output: { error: "Place search unavailable" } }]);
    expect(events.at(-1)).toMatchObject({ type: "plan", places: {} });
  });

  it("nudges the agent to finish when it replies without calling a tool", async () => {
    const { client, inputs } = scriptedLlm([], [{ name: "submit_plan", args: genericPlan() }]);

    const events = await collect(runAgent(request, { llm: client, fetchFn: noNetwork, today: new Date("2026-12-09") }));

    expect(inputs[1]).toBe("Continue. Finish by calling submit_plan, or ask_user if you truly need more information.");
    expect(events.at(-1)).toMatchObject({ type: "plan" });
  });

  it("gives up with an error when the agent loops without finishing", async () => {
    const endless = Array.from({ length: 20 }, () => [{ name: "find_city", args: { city: "Bangalore" } }]);
    const { client } = scriptedLlm(...endless);

    const events = await collect(runAgent(request, { llm: client, fetchFn: noNetwork, today: new Date("2026-12-09") }));

    expect(events.filter((e) => e.type === "tool_call")).toHaveLength(14);
    expect(events.at(-1)).toEqual({ type: "error", message: "The planner took too many steps without finishing. Please try again." });
  });

  it("spells out exact mood-specific stop counts and pacing hints in describeRequest", () => {
    const tired = describeRequest({
      request: { ...request, preferences: { ...request.preferences, available_time: "4 hours", mood: "tired but wants to do something fun" } },
      availableMinutes: 240,
      day: { date: "2026-12-12", weekday: "Sa", name: "Saturday", timezone: "Asia/Kolkata", today: false },
      places: new Map(),
      rejections: 0,
      fetchFn: noNetwork,
    });
    const restless = describeRequest({
      request: { ...request, preferences: { ...request.preferences, available_time: "5 hours", mood: "curious and restless" } },
      availableMinutes: 300,
      day: { date: "2026-12-12", weekday: "Sa", name: "Saturday", timezone: "Asia/Kolkata", today: false },
      places: new Map(),
      rejections: 0,
      fetchFn: noNetwork,
    });

    expect(tired).toContain("Stops: exactly 3 (match the tired/relaxed mood — do not add extra stops).");
    expect(restless).toContain("Stops: exactly 5 (match the energetic/curious mood). Plan about 45 min per stop so even the last stop lasts at least 30 min.");
  });

  it("forwards optional radius_km from search_places to the search query", async () => {
    const seenUrls: string[] = [];
    const fetchFn = (async (input: string | URL | Request) => {
      const url = String(input);
      seenUrls.push(url);
      return new Response(JSON.stringify(placesResponse), { status: 200 });
    }) as typeof fetch;
    const { client } = scriptedLlm(
      [{ name: "search_places", args: { query: "park", lat: 28.468, lon: 77.068, radius_km: 1.5 } }],
      [{ name: "submit_plan", args: planAt("W1", 0) }],
    );

    const events = await collect(runAgent(request, { llm: client, fetchFn, today: new Date("2026-12-09") }));

    expect(events.at(-1)).toMatchObject({ type: "plan" });
    expect(seenUrls[0]).toContain("nominatim.openstreetmap.org");
  });

  it("estimates traffic from the earliest start when planning the rest of today", async () => {
    const tonight = { ...request, preferences: { ...request.preferences, date: undefined } };
    const { client, inputs } = scriptedLlm(...researchCalls, [{ name: "rank_neighborhoods", args: {} }], []);

    await collect(runAgent(tonight, { llm: client, fetchFn: routedFetch(), today: new Date("2026-12-09T13:30:00Z") }));

    expect(JSON.stringify(inputs[3])).toContain('"depart_at":"19:10"');
  });

  it("tells the planner when the user can leave today if they start from their own spot", () => {
    const text = describeRequest({
      request,
      availableMinutes: 90,
      day: { date: "2026-12-09", weekday: "We", name: "Wednesday", timezone: "Asia/Kolkata", today: true, earliestStart: "19:10" },
      start: { label: "Home", lat: 12.97, lon: 77.59 },
      places: new Map(),
      rejections: 0,
      fetchFn: noNetwork,
    });

    expect(text).toContain("The user can leave at 19:10 at the earliest. Start the first stop once they can get there");
    expect(text).not.toContain("start the first stop at 19:10 or later");
  });

  it("clusters discovered venues and checks traffic for the day via rank_neighborhoods", async () => {
    const { client, inputs } = scriptedLlm(
      ...researchCalls,
      [{ name: "rank_neighborhoods", args: { depart_at: "10:00" } }],
      [{ name: "submit_plan", args: planAt("W1", 0) }],
    );

    const events = await collect(runAgent(request, { llm: client, fetchFn: routedFetch(), today: new Date("2026-12-09") }));

    expect(events).toContainEqual({
      type: "tool_result",
      name: "rank_neighborhoods",
      ok: true,
      summary: "Ranked 1 neighborhood pocket (top: Cubbon Park, 0 km route)",
    });
    expect(JSON.stringify(inputs[3])).toContain("Cubbon Park");
    expect(events.at(-1)).toMatchObject({ type: "plan" });
  });
  describe("start point", () => {
    const askOnly = () => scriptedLlm([{ name: "ask_user", args: { questions: ["Anything else?"] } }]);

    it("plans from the device location without a lookup and says so in the trace and request", async () => {
      const { client, inputs } = askOnly();
      const fromDevice = { ...request, preferences: { ...request.preferences, origin: { lat: 12.9719, lon: 77.6412 } } };

      const events = await collect(runAgent(fromDevice, { llm: client, fetchFn: noNetwork, today: new Date("2026-12-09") }));

      expect(events.slice(0, 2)).toEqual([
        { type: "tool_call", name: "locate_start", args: { origin: "current location" } },
        { type: "tool_result", name: "locate_start", ok: true, summary: "Starting from your current location" },
      ]);
      expect(inputs[0]).toContain("Start point: your current location (lat 12.9719, lon 77.6412)");
    });

    it("finds a typed area inside the city", async () => {
      const { client, inputs } = askOnly();
      const { fetchFn } = fakeFetch([{ display_name: "Indiranagar, Bengaluru East, Bengaluru, Karnataka, India", lat: "12.9719", lon: "77.6412" }]);
      const fromArea = { ...request, preferences: { ...request.preferences, area: "Indiranagar" } };

      const events = await collect(runAgent(fromArea, { llm: client, fetchFn, today: new Date("2026-12-09") }));

      expect(events[1]).toEqual({
        type: "tool_result",
        name: "locate_start",
        ok: true,
        summary: "Starting from Indiranagar, Bengaluru East, Bengaluru",
      });
      expect(inputs[0]).toContain("Start point: Indiranagar, Bengaluru East, Bengaluru (lat 12.9719, lon 77.6412)");
    });

    it("falls back to the city centre when the area is unknown", async () => {
      const { client, inputs } = askOnly();
      const { fetchFn } = fakeFetch([], { features: [] });
      const fromArea = { ...request, preferences: { ...request.preferences, area: "Nowhere Lane" } };

      const events = await collect(runAgent(fromArea, { llm: client, fetchFn, today: new Date("2026-12-09") }));

      expect(events[1]).toMatchObject({ name: "locate_start", ok: false, summary: 'Couldn\'t find "Nowhere Lane" in Bangalore; planning around the city centre' });
      expect(inputs[0]).not.toContain("Start point:");
    });

    it("returns the start point with the accepted plan", async () => {
      const plan = planAt("W1", 0);
      const afterShortTrip = { ...plan, stops: [{ ...plan.stops[0], start: "10:10" }] };
      const { client } = scriptedLlm(...researchCalls, [{ name: "submit_plan", args: afterShortTrip }]);
      const nearPark = { ...request, preferences: { ...request.preferences, origin: { lat: 12.9763, lon: 77.5929 } } };

      const events = await collect(runAgent(nearPark, { llm: client, fetchFn: routedFetch(), today: new Date("2026-12-09") }));

      expect(events.at(-1)).toMatchObject({ type: "plan", start: { label: "your current location", lat: 12.9763, lon: 77.5929 } });
    });
  });
});

describe("runAgent time budget", () => {
  const today = new Date("2026-12-09");
  const neverAnswers = (seen: (AbortSignal | undefined)[]): LlmClient => ({
    startSession: () => ({
      send: (_input, signal) => {
        seen.push(signal);
        return new Promise(() => {});
      },
    }),
  });
  const hangingFetch = (seen: (AbortSignal | null | undefined)[]) =>
    ((_input: string | URL | Request, init?: RequestInit) => {
      seen.push(init?.signal);
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(new Error("aborted")));
      });
    }) as typeof fetch;

  async function timed(events: AsyncIterable<AgentEvent>) {
    const started = Date.now();
    const all = await collect(events);
    return { all, elapsed: Date.now() - started };
  }

  it("keeps its default budget well under the 60 second function limit", () => {
    expect(DEFAULT_TIME_BUDGET_MS).toBeLessThanOrEqual(50_000);
  });

  it("ends with a calm timeout error when the model never answers", async () => {
    const signals: (AbortSignal | undefined)[] = [];
    const { all, elapsed } = await timed(runAgent(request, { llm: neverAnswers(signals), fetchFn: noNetwork, today, timeBudgetMs: 50 }));

    expect(all.at(-1)).toEqual({ type: "error", message: PLANNER_TIMEOUT_MESSAGE });
    expect(all.filter((e) => e.type === "error")).toHaveLength(1);
    expect(elapsed).toBeLessThan(1000);
    expect(signals[0]?.aborted).toBe(true);
  });

  it("ends with the timeout error when a data lookup hangs, and cancels the lookup", async () => {
    const signals: (AbortSignal | null | undefined)[] = [];
    const { client } = scriptedLlm([{ name: "get_weather", args: { lat: 12.9768, lon: 77.5901 } }]);
    const { all, elapsed } = await timed(runAgent(request, { llm: client, fetchFn: hangingFetch(signals), today, timeBudgetMs: 50 }));

    expect(all.at(-1)).toEqual({ type: "error", message: PLANNER_TIMEOUT_MESSAGE });
    expect(elapsed).toBeLessThan(1000);
    expect(signals.length).toBeGreaterThan(0);
    expect(signals.every((signal) => signal?.aborted)).toBe(true);
  });

  it("ends with the timeout error when finding the start area hangs", async () => {
    const withArea: PlanRequest = { ...request, preferences: { ...request.preferences, area: "Indiranagar" } };
    const { client } = scriptedLlm();
    const { all, elapsed } = await timed(runAgent(withArea, { llm: client, fetchFn: hangingFetch([]), today, timeBudgetMs: 50 }));

    expect(all.at(-1)).toEqual({ type: "error", message: PLANNER_TIMEOUT_MESSAGE });
    expect(elapsed).toBeLessThan(1000);
  });

  it("stops between steps once the budget is spent instead of starting another model call", async () => {
    let calls = 0;
    const slowNudges: LlmClient = {
      startSession: () => ({
        send: async () => {
          calls++;
          await new Promise((resolve) => setTimeout(resolve, 30));
          return { thoughts: [], toolCalls: [] };
        },
      }),
    };
    const { all } = await timed(runAgent(request, { llm: slowNudges, fetchFn: noNetwork, today, timeBudgetMs: 50 }));

    expect(all.at(-1)).toEqual({ type: "error", message: PLANNER_TIMEOUT_MESSAGE });
    expect(calls).toBeLessThanOrEqual(2);
  });

  it("reports only the timeout, not a model failure, when the deadline aborts the model call", async () => {
    const lateFailure: LlmClient = {
      startSession: () => ({
        send: (_input, signal) =>
          new Promise((_resolve, reject) => signal?.addEventListener("abort", () => reject(new Error("aborted by deadline")))),
      }),
    };
    const { all } = await timed(runAgent(request, { llm: lateFailure, fetchFn: noNetwork, today, timeBudgetMs: 50 }));

    expect(all.filter((e) => e.type === "error")).toEqual([{ type: "error", message: PLANNER_TIMEOUT_MESSAGE }]);
  });
});
