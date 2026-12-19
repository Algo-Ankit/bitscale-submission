import type { AgentEvent } from "./agent/events";
import { type AgentDeps, runAgent } from "./agent/run-agent";
import { planRequestSchema } from "./domain";
import { errorMessage } from "./errors";
import { resolvePlanDay } from "./plan-day";
import { parseDuration } from "./time";

export function planHandler(makeDeps: () => AgentDeps) {
  return async (request: Request): Promise<Response> => {
    const parsed = planRequestSchema.safeParse(await request.json().catch(() => null));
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

    return new Response(toNdjson(runAgent(parsed.data, deps)), {
      headers: { "Content-Type": "application/x-ndjson", "Cache-Control": "no-cache" },
    });
  };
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
