import { describe, expect, it } from "vitest";
import { fakeFetch } from "../data/fake-fetch";
import type { Plan, PlanRequest } from "../domain";
import type { AgentEvent } from "./events";
import type { LlmClient, LlmReply, ToolCall } from "./llm";
import { runAgent } from "./run-agent";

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
    budget: 2000,
    available_time: "90 minutes",
    mood: "tired but wants to do something fun",
    interests: ["food", "walks"],
    constraints: ["vegetarian"],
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
const weatherResponse = {
  daily: { weather_code: [0], temperature_2m_max: [29], temperature_2m_min: [16], precipitation_probability_max: [5] },
};
const placesResponse = [
  { osm_type: "way", osm_id: 1, name: "Cubbon Park", type: "park", lat: "12.9763", lon: "77.5929", extratags: null },
];

const genericPlan = (): Plan => ({ ...planAt("W1", 0), stops: [{ ...planAt("W1", 0).stops[0], place_id: undefined }] });

function planAt(placeId: string, estimated_cost: number): Plan {
  return {
    headline: "Green and slow",
    summary: "Gentle walk for a tired day.",
    stops: [{ place_id: placeId, title: "Walk in Cubbon Park", start: "10:00", end: "11:30", estimated_cost, why: "You like walks" }],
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
    const { fetchFn } = fakeFetch(cityResponse, noPhotonCities, weatherResponse, placesResponse);

    const events = await collect(runAgent(request, { llm: client, fetchFn, today: new Date("2026-12-09") }));

    expect(events.filter((e) => e.type === "tool_result")).toEqual([
      { type: "tool_result", name: "find_city", ok: true, summary: "Found Bengaluru, Karnataka, India" },
      { type: "tool_result", name: "get_weather", ok: true, summary: "Saturday 2026-12-12: clear sky, 16-29°C, 5% rain" },
      { type: "tool_result", name: "search_places", ok: true, summary: '1 places for "park"' },
      { type: "tool_result", name: "submit_plan", ok: true, summary: "Plan accepted: 100 total, 90 min" },
    ]);
    expect(events.at(-1)).toMatchObject({
      type: "plan",
      plan: planAt("W1", 0),
      check: { total_cost: 100, total_minutes: 90, issues: [] },
      places: { W1: { name: "Cubbon Park" } },
    });
    expect(inputs[0]).toContain("Plan my Saturday, 2026-12-12.");
  });

  it("sends rejection issues back so the agent can revise the plan", async () => {
    const overBudget = planAt("W1", 5000);
    const { client, inputs } = scriptedLlm(
      ...researchCalls,
      [{ name: "submit_plan", args: overBudget }],
      [{ name: "submit_plan", args: planAt("W1", 0) }],
    );
    const { fetchFn } = fakeFetch(cityResponse, noPhotonCities, weatherResponse, placesResponse);

    const events = await collect(runAgent(request, { llm: client, fetchFn, today: new Date("2026-12-09") }));

    expect(events).toContainEqual({
      type: "tool_result",
      name: "submit_plan",
      ok: false,
      summary: "Plan rejected: Plan costs 5100 but the budget is 2000. Cut 3100.",
    });
    expect(inputs[3]).toEqual([
      {
        call: { name: "submit_plan", args: overBudget },
        output: { accepted: false, issues: ["Plan costs 5100 but the budget is 2000. Cut 3100."] },
      },
    ]);
    expect(events.at(-1)).toMatchObject({ type: "plan", check: { issues: [] } });
  });

  it("ships the plan with its issues after two rejected revisions", async () => {
    const overBudget = { name: "submit_plan", args: planAt("W1", 5000) };
    const { client } = scriptedLlm(...researchCalls, [overBudget], [overBudget], [overBudget]);
    const { fetchFn } = fakeFetch(cityResponse, noPhotonCities, weatherResponse, placesResponse);

    const events = await collect(runAgent(request, { llm: client, fetchFn, today: new Date("2026-12-09") }));

    expect(events.at(-1)).toMatchObject({
      type: "plan",
      check: { issues: [{ severity: "error", message: "Plan costs 5100 but the budget is 2000. Cut 3100." }] },
    });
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

  it("turns a model failure into a readable error event", async () => {
    const { client } = scriptedLlm(new Error("quota exceeded"));

    const events = await collect(runAgent(request, { llm: client, fetchFn: noNetwork, today: new Date("2026-12-09") }));

    expect(events).toEqual([{ type: "error", message: "The AI planner failed: quota exceeded" }]);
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

    expect(events.filter((e) => e.type === "tool_call")).toHaveLength(12);
    expect(events.at(-1)).toEqual({ type: "error", message: "The planner took too many steps without finishing. Please try again." });
  });
});
