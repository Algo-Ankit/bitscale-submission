import type { AgentEvent } from "@/lib/agent/events";

const STEP_LABELS: Record<string, (args: Record<string, unknown>) => string> = {
  find_city: (args) => `Find ${args.city}`,
  get_weather: () => "Check Saturday's forecast",
  search_places: (args) => `Search for “${args.query}”`,
  submit_plan: () => "Check budget, time and travel",
  ask_user: () => "Ask you a question",
};

interface Step {
  label: string;
  tool: string;
  result?: { ok: boolean; summary: string };
  thoughts: string[];
}

function toSteps(events: AgentEvent[]): Step[] {
  const steps: Step[] = [];
  let thoughts: string[] = [];
  for (const event of events) {
    if (event.type === "thought") thoughts.push(event.text.replaceAll("**", ""));
    if (event.type === "tool_call") {
      steps.push({ label: STEP_LABELS[event.name]?.(event.args) ?? event.name, tool: event.name, thoughts });
      thoughts = [];
    }
    if (event.type === "tool_result") {
      const step = steps.findLast((s) => s.tool === event.name && !s.result);
      if (step) step.result = { ok: event.ok, summary: event.summary };
    }
  }
  return steps;
}

export function AgentTrace({ events, running, seconds }: { events: AgentEvent[]; running: boolean; seconds?: number }) {
  const steps = toSteps(events);
  const title = running ? "Planning" : "How I planned this";
  const meta = [`${steps.length} ${steps.length === 1 ? "step" : "steps"}`, seconds !== undefined && `${seconds} s`].filter(Boolean).join(" · ");
  return (
    <details key={running ? "live" : "done"} open={running} className="group rounded-2xl border border-ink/10 bg-white/70">
      <summary className="flex cursor-pointer list-none items-center gap-3 px-5 py-3">
        <span
          aria-hidden
          className={`size-2.5 rounded-full ${running ? "bg-marigold motion-safe:animate-pulse" : "bg-park"}`}
        />
        <span className="font-display font-semibold">{title}</span>
        <span className="text-sm text-ink-soft">{meta}</span>
        <span aria-hidden className="ml-auto text-ink-soft transition-transform group-open:rotate-90">
          ›
        </span>
      </summary>
      <ol className="space-y-3 px-5 pb-4" aria-live="polite">
        {steps.map((step, i) => (
          <li key={i} className="grid grid-cols-[1.25rem_1fr] gap-x-3 text-sm">
            <StatusIcon result={step.result} />
            <div>
              <p className="font-medium">
                {step.label} <code className="ml-1 text-xs font-normal text-ink-soft">{step.tool}</code>
              </p>
              {step.result && (
                <p className={step.result.ok ? "text-ink-soft" : "text-brick"}>{step.result.summary}</p>
              )}
              {step.thoughts.map((thought) => (
                <p key={thought} className="mt-1 line-clamp-2 border-l-2 border-ink/10 pl-2 text-xs italic text-ink-soft">
                  {thought}
                </p>
              ))}
            </div>
          </li>
        ))}
      </ol>
    </details>
  );
}

function StatusIcon({ result }: { result?: Step["result"] }) {
  if (!result) return <span aria-label="Running" className="mt-1 size-3 rounded-full border-2 border-marigold motion-safe:animate-spin border-t-transparent" />;
  return result.ok ? (
    <span aria-label="Done" className="text-park">✓</span>
  ) : (
    <span aria-label="Problem" className="text-brick">✕</span>
  );
}
