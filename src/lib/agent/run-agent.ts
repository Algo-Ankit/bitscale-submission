import type { PlanRequest } from "../domain";
import { errorMessage } from "../errors";
import { nextSaturday, parseDuration } from "../time";
import type { AgentEvent } from "./events";
import type { LlmClient, LlmReply, ToolResult } from "./llm";
import { SYSTEM_PROMPT, describeRequest } from "./prompt";
import { type AgentContext, runTool, toolSpecs } from "./tools";

export interface AgentDeps {
  llm: LlmClient;
  fetchFn: typeof fetch;
  today: Date;
}

const MAX_STEPS = 12;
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
  const session = deps.llm.startSession(SYSTEM_PROMPT, toolSpecs);
  let input: string | ToolResult[] = describeRequest(ctx);

  for (let step = 0; step < MAX_STEPS; step++) {
    let reply: LlmReply;
    try {
      reply = await session.send(input);
    } catch (error) {
      yield { type: "error", message: `The AI planner failed: ${errorMessage(error)}` };
      return;
    }
    for (const text of reply.thoughts) yield { type: "thought", text };

    const results: ToolResult[] = [];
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
    input = results.length > 0 ? results : NUDGE;
  }
  yield { type: "error", message: "The planner took too many steps without finishing. Please try again." };
}
