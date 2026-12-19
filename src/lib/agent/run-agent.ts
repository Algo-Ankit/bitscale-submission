import type { PlanRequest } from "../domain";
import { PLANNER_TIMEOUT_MESSAGE, plannerFailureMessage } from "../errors";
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
  timeBudgetMs?: number;
  cache?: LookupCache;
}

export const DEFAULT_TIME_BUDGET_MS = 50_000;

const MAX_STEPS = 14;
const PARALLEL_TOOLS = new Set(["find_city", "get_weather", "search_places"]);
const NUDGE = "Continue. Finish by calling submit_plan, or ask_user if you truly need more information.";

const TIMED_OUT = Symbol("timed out");

function beforeDeadline<T>(start: () => Promise<T>, deadline: AbortSignal): Promise<T | typeof TIMED_OUT> {
  if (deadline.aborted) return Promise.resolve(TIMED_OUT);
  const work = start();
  work.catch(() => {});
  return new Promise((resolve, reject) => {
    const stop = () => resolve(TIMED_OUT);
    deadline.addEventListener("abort", stop, { once: true });
    work.then(resolve, reject).finally(() => deadline.removeEventListener("abort", stop));
  });
}

function boundFetch(fetchFn: typeof fetch, deadline: AbortSignal): typeof fetch {
  return (input, init) =>
    fetchFn(input, { ...init, signal: init?.signal ? AbortSignal.any([init.signal, deadline]) : deadline });
}

export async function* runAgent(request: PlanRequest, deps: AgentDeps): AsyncGenerator<AgentEvent> {
  const clock = new AbortController();
  const timer = setTimeout(() => clock.abort(), deps.timeBudgetMs ?? DEFAULT_TIME_BUDGET_MS);
  try {
    yield* plan(request, deps, clock.signal);
  } finally {
    clearTimeout(timer);
    clock.abort();
  }
}

async function* plan(request: PlanRequest, deps: AgentDeps, deadline: AbortSignal): AsyncGenerator<AgentEvent> {
  const timedOut: AgentEvent = { type: "error", message: PLANNER_TIMEOUT_MESSAGE };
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
    fetchFn: boundFetch(deps.fetchFn, deadline),
    cache: deps.cache,
  };
  const lookups = lookUpBeforeAi(ctx);
  for (;;) {
    const step = await beforeDeadline(() => lookups.next(), deadline);
    if (step === TIMED_OUT) {
      lookups.return([]).catch(() => {});
      yield timedOut;
      return;
    }
    if (step.done) {
      ctx.lookedUp = step.value;
      break;
    }
    yield step.value;
  }

  const session = deps.llm.startSession(SYSTEM_PROMPT, toolSpecs);
  let input: string | ToolResult[] = describeRequest(ctx);

  for (let step = 0; step < MAX_STEPS; step++) {
    let reply: LlmReply | typeof TIMED_OUT;
    try {
      reply = await beforeDeadline(() => session.send(input, deadline), deadline);
    } catch (error) {
      yield { type: "error", message: plannerFailureMessage(error) };
      return;
    }
    if (reply === TIMED_OUT) {
      yield timedOut;
      return;
    }
    for (const text of reply.thoughts) yield { type: "thought", text };

    const results: ToolResult[] = [];
    if (reply.toolCalls.length > 1 && reply.toolCalls.every((call) => PARALLEL_TOOLS.has(call.name))) {
      const pending = reply.toolCalls.map((call) => ({ call, promise: runTool(call, ctx) }));
      for (const { call, promise } of pending) {
        yield { type: "tool_call", name: call.name, args: call.args };
        const outcome = await beforeDeadline(() => promise, deadline);
        if (outcome === TIMED_OUT) {
          yield timedOut;
          return;
        }
        yield { type: "tool_result", name: call.name, ok: outcome.ok, summary: outcome.summary };
        results.push({ call, output: outcome.output });
      }
    } else {
      for (const call of reply.toolCalls) {
        yield { type: "tool_call", name: call.name, args: call.args };
        const outcome = await beforeDeadline(() => runTool(call, ctx), deadline);
        if (outcome === TIMED_OUT) {
          yield timedOut;
          return;
        }
        yield { type: "tool_result", name: call.name, ok: outcome.ok, summary: outcome.summary };
        if (outcome.final) {
          yield outcome.final;
          return;
        }
        results.push({ call, output: outcome.output });
      }
    }
    input = results.length > 0 ? results : NUDGE;
    if (deadline.aborted) {
      yield timedOut;
      return;
    }
  }
  yield { type: "error", message: "The planner took too many steps without finishing. Please try again." };
}
