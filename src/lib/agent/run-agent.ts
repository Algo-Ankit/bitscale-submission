import type { PlanRequest } from "../domain";
import { plannerFailureMessage } from "../errors";
import { nextSaturday, parseDuration } from "../time";
import type { AgentEvent } from "./events";
import type { LlmClient, LlmReply, ToolResult } from "./llm";
import { SYSTEM_PROMPT, describeRequest } from "./prompt";
import { type AgentContext, locateStart, runTool, toolSpecs } from "./tools";

export interface AgentDeps {
  llm: LlmClient;
  fetchFn: typeof fetch;
  today: Date;
  /** Milliseconds now; tests pass a fake clock. */
  now?: () => number;
}

const MAX_STEPS = 14;
/** After this long the planner is told to submit its best plan with what it has. */
export const WRAP_UP_MS = 75_000;
/** After this long the run stops with a clear message, well before the server's own limit cuts the stream. */
export const GIVE_UP_MS = 200_000;
const WRAP_UP = "Time is nearly up. Call submit_plan now with your best plan from the places you already have.";
const OUT_OF_TIME = "The planner ran out of time before it finished. Please try again, maybe with fewer interests.";
const PARALLEL_TOOLS = new Set(["find_city", "get_weather", "search_places"]);
const NUDGE = "Continue. Finish by calling submit_plan, or ask_user if you truly need more information.";

export async function* runAgent(request: PlanRequest, deps: AgentDeps): AsyncGenerator<AgentEvent> {
  const now = deps.now ?? Date.now;
  const startedAt = now();
  const ctx: AgentContext = {
    request,
    availableMinutes: parseDuration(request.preferences.available_time) ?? 0,
    saturday: nextSaturday(deps.today),
    places: new Map(),
    rejections: 0,
    fetchFn: deps.fetchFn,
  };
  const { area, origin } = request.preferences;
  if (area || origin) {
    yield { type: "tool_call", name: "locate_start", args: origin ? { origin: "current location" } : { area } };
    const located = await locateStart(ctx);
    yield { type: "tool_result", name: "locate_start", ok: located.ok, summary: located.summary };
  }

  const session = deps.llm.startSession(SYSTEM_PROMPT, toolSpecs);
  let input: string | ToolResult[] = describeRequest(ctx);

  for (let step = 0; step < MAX_STEPS; step++) {
    const elapsed = now() - startedAt;
    if (elapsed >= GIVE_UP_MS) {
      yield { type: "error", message: OUT_OF_TIME };
      return;
    }
    if (elapsed >= WRAP_UP_MS) input = hurry(input);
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

function hurry(input: string | ToolResult[]): string | ToolResult[] {
  if (typeof input === "string") return WRAP_UP;
  return input.map((result) => ({ ...result, output: { result: result.output, note: WRAP_UP } }));
}
