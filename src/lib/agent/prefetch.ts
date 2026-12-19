import type { City } from "../data/cities";
import type { AgentEvent } from "./events";
import type { ToolCall } from "./llm";
import { type AgentContext, locateStart, runTool, type ToolOutcome } from "./tools";

interface Point {
  lat: number;
  lon: number;
}

function foundCities(outcome: ToolOutcome): City[] {
  if (!outcome.ok) return [];
  return (outcome.output as { cities?: City[] }).cities ?? [];
}

function lookedUpLine(call: ToolCall, where: string | undefined, outcome: ToolOutcome): string {
  return `- ${call.name}(${JSON.stringify(call.args)})${where ? `, forecast for ${where}` : ""}: ${JSON.stringify(outcome.output)}`;
}

/** Finds the start point, the city and, when the place is clear, the day's weather, all before the first AI turn. */
export async function* lookUpBeforeAi(ctx: AgentContext): AsyncGenerator<AgentEvent, string[]> {
  const { city, area, origin } = ctx.request.preferences;
  const cityCall: ToolCall = { name: "find_city", args: { city } };
  const lines: string[] = [];

  const locating = area || origin ? locateStart(ctx) : undefined;
  const finding = runTool(cityCall, ctx);
  const weatherPoint = (async (): Promise<(Point & { where: string }) | undefined> => {
    if (origin) return { ...origin, where: "the start point" };
    const located = await locating;
    if (located?.ok && ctx.start) return { lat: ctx.start.lat, lon: ctx.start.lon, where: "the start point" };
    const cities = foundCities(await finding);
    return cities.length === 1 ? { lat: cities[0].lat, lon: cities[0].lon, where: cities[0].label } : undefined;
  })().catch(() => undefined);
  const weathering = weatherPoint.then((point) => {
    if (!point) return undefined;
    const call: ToolCall = { name: "get_weather", args: { lat: point.lat, lon: point.lon } };
    return runTool(call, ctx).then((outcome) => ({ call, outcome, where: point.where }));
  });

  if (locating) {
    yield { type: "tool_call", name: "locate_start", args: origin ? { origin: "current location" } : { area } };
    const located = await locating;
    yield { type: "tool_result", name: "locate_start", ok: located.ok, summary: located.summary };
  }
  yield { type: "tool_call", name: cityCall.name, args: cityCall.args };
  const found = await finding;
  yield { type: "tool_result", name: cityCall.name, ok: found.ok, summary: found.summary };
  if (found.ok) lines.push(lookedUpLine(cityCall, undefined, found));

  const weather = await weathering;
  if (weather) {
    yield { type: "tool_call", name: weather.call.name, args: weather.call.args };
    yield { type: "tool_result", name: weather.call.name, ok: weather.outcome.ok, summary: weather.outcome.summary };
    if (weather.outcome.ok) lines.push(lookedUpLine(weather.call, weather.where, weather.outcome));
  }
  return lines;
}
