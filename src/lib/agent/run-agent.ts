import type { PlanRequest } from "../domain";
import { plannerFailureMessage } from "../errors";
import { resolvePlanDay } from "../plan-day";
import { parseDuration } from "../time";
import type { AgentEvent } from "./events";
import type { LookupCache } from "../lookup-cache";
import type { LlmClient, LlmReply, ToolResult } from "./llm";
import { lookUpBeforeAi } from "./prefetch";
import { SYSTEM_PROMPT, describeRequest } from "./prompt";
import { type AgentContext, runTool, toolSpecs } from "./tools";

export interface AgentDeps {
  llm: LlmClient;
  fetchFn: typeof fetch;
  today: Date;
  cache?: LookupCache;
}

const MAX_STEPS = 14;
const PARALLEL_TOOLS = new Set(["find_city", "get_weather", "search_places"]);
const NUDGE = "Continue. Finish by calling submit_plan, or ask_user if you truly need more information.";

export async function* runAgent(request: PlanRequest, deps: AgentDeps): AsyncGenerator<AgentEvent> {
  const availableMinutes = parseDuration(request.preferences.available_time) ?? 0;
  const planned = resolvePlanDay(request.preferences, availableMinutes, deps.today);
  if (!planned.ok) {
    yield { type: "error", message: planned.message };
    return;
  }
  const ctx: AgentContext = {
    request,
    availableMinutes,
    day: planned.day,
    places: new Map(),
    rejections: 0,
    fetchFn: deps.fetchFn,
    cache: deps.cache,
  };
  ctx.lookedUp = yield* lookUpBeforeAi(ctx);

  const session = deps.llm.startSession(SYSTEM_PROMPT, toolSpecs);
  let input: string | ToolResult[] = describeRequest(ctx);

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
