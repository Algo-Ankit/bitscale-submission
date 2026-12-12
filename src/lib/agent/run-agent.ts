import type { PlanRequest } from "../domain";
import { plannerFailureMessage } from "../errors";
import { nextSaturday, parseDuration } from "../time";
import type { AgentEvent } from "./events";
import type { LlmClient, LlmReply, ToolCall, ToolResult } from "./llm";
import { SYSTEM_PROMPT, describeRequest } from "./prompt";
import { type AgentContext, locateStart, runTool, type ToolOutcome, toolSpecs } from "./tools";

export interface AgentDeps {
  llm: LlmClient;
  fetchFn: typeof fetch;
  today: Date;
  /** Look up the city and its weather before the model's first turn. On unless set to false. */
  lookAhead?: boolean;
}

const MAX_STEPS = 14;
const PARALLEL_TOOLS = new Set(["find_city", "get_weather", "search_places"]);
const NUDGE = "Continue. Finish by calling submit_plan, or ask_user if you truly need more information.";

export async function* runAgent(request: PlanRequest, deps: AgentDeps): AsyncGenerator<AgentEvent> {
  const ctx: AgentContext = {
    request,
    availableMinutes: parseDuration(request.preferences.available_time) ?? 0,
    saturday: nextSaturday(deps.today),
    places: new Map(),
    rejections: 0,
    fetchFn: deps.fetchFn,
  };
  const { city, area, origin } = request.preferences;
  if (area || origin) {
    yield { type: "tool_call", name: "locate_start", args: origin ? { origin: "current location" } : { area } };
    const located = await locateStart(ctx);
    yield { type: "tool_result", name: "locate_start", ok: located.ok, summary: located.summary };
  }

  // Looking up the city and its weather here saves the model two full turns of asking for them.
  const lookedUp: Record<string, unknown> = {};
  if (deps.lookAhead !== false) {
    const found = yield* lookUp({ name: "find_city", args: { city } }, ctx);
    lookedUp.find_city = found.output;
    const firstCity = found.ok ? (found.output as { cities: { lat: number; lon: number }[] }).cities[0] : undefined;
    const point = ctx.start ?? firstCity;
    if (point) {
      const weather = yield* lookUp({ name: "get_weather", args: { lat: point.lat, lon: point.lon } }, ctx);
      if (weather.ok) lookedUp.get_weather = weather.output;
    }
  }

  const session = deps.llm.startSession(SYSTEM_PROMPT, toolSpecs);
  let input: string | ToolResult[] = describeRequest(ctx);
  if (Object.keys(lookedUp).length > 0) input += `\n\nAlready looked up for you:\n${JSON.stringify(lookedUp)}`;

  for (let step = 0; step < MAX_STEPS; step++) {
    let reply: LlmReply;
    try {
      reply = await session.send(input);
    } catch (error) {
      yield { type: "error", message: plannerFailureMessage(error) };
      return;
    }
    for (const text of reply.thoughts) yield { type: "thought", text };

    const results: ToolResult[] = [];
    if (reply.toolCalls.length > 1 && reply.toolCalls.every((call) => PARALLEL_TOOLS.has(call.name))) {
      const pending = reply.toolCalls.map((call) => ({ call, promise: runTool(call, ctx) }));
      for (const { call, promise } of pending) {
        yield { type: "tool_call", name: call.name, args: call.args };
        const outcome = await promise;
        yield { type: "tool_result", name: call.name, ok: outcome.ok, summary: outcome.summary };
        results.push({ call, output: outcome.output });
      }
    } else {
      for (const call of reply.toolCalls) {
        yield { type: "tool_call", name: call.name, args: call.args };
        const outcome = await runTool(call, ctx);
        yield { type: "tool_result", name: call.name, ok: outcome.ok, summary: outcome.summary };
        if (outcome.final) {
          yield outcome.final;
          return;
        }
        results.push({ call, output: outcome.output });
      }
    }
    input = results.length > 0 ? results : NUDGE;
  }
  yield { type: "error", message: "The planner took too many steps without finishing. Please try again." };
}

async function* lookUp(call: ToolCall, ctx: AgentContext): AsyncGenerator<AgentEvent, ToolOutcome> {
  yield { type: "tool_call", name: call.name, args: call.args };
  const outcome = await runTool(call, ctx);
  yield { type: "tool_result", name: call.name, ok: outcome.ok, summary: outcome.summary };
  return outcome;
}
