import type { AgentEvent } from "./agent/events";
import { type AgentDeps, runAgent } from "./agent/run-agent";
import { planRequestSchema } from "./domain";
import { errorMessage } from "./errors";
import { resolvePlanDay } from "./plan-day";
import type { QuotaResult } from "./plan-quota";
import { BodyTooLargeError, readBodyCapped } from "./read-body";
import { parseDuration } from "./time";

const MAX_BODY_BYTES = 16 * 1024;

export type PlanGuard = (request: Request) => Promise<QuotaResult>;

export function planHandler(makeDeps: () => AgentDeps, guard?: PlanGuard) {
  return async (request: Request): Promise<Response> => {
    let text: string;
    try {
      text = await readBodyCapped(request, MAX_BODY_BYTES);
    } catch (error) {
      if (error instanceof BodyTooLargeError) return Response.json({ error: "That request is too large." }, { status: 413 });
      text = "";
    }
    const parsed = planRequestSchema.safeParse(parseJson(text));
    if (!parsed.success) return Response.json({ error: parsed.error.issues[0].message }, { status: 400 });

    let deps: AgentDeps;
    try {
      deps = makeDeps();
    } catch (error) {
      return Response.json({ error: errorMessage(error) }, { status: 503 });
    }

    const { preferences } = parsed.data;
    const planned = resolvePlanDay(preferences, parseDuration(preferences.available_time) ?? 0, deps.today);
    if (!planned.ok) return Response.json({ error: planned.message }, { status: 400 });

    if (guard) {
      const quota = await guard(request).catch(() => null);
      if (!quota) return Response.json({ error: "The planner is busy right now. Try again in a minute." }, { status: 503 });
      if (!quota.ok) {
        return Response.json({ error: quota.message }, { status: quota.status, headers: { "Retry-After": String(quota.retryAfterSeconds) } });
      }
    }

    return new Response(toNdjson(runAgent(parsed.data, deps)), {
      headers: { "Content-Type": "application/x-ndjson", "Cache-Control": "no-cache" },
    });
  };
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function toNdjson(events: AsyncGenerator<AgentEvent>): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream({
    async pull(controller) {
      const { done, value } = await events.next();
      if (done) controller.close();
      else controller.enqueue(encoder.encode(`${JSON.stringify(value)}\n`));
    },
    async cancel() {
      await events.return(undefined);
    },
  });
}
