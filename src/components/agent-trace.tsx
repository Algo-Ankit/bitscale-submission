import type { AgentEvent } from "@/lib/agent/events";

const STEP_LABELS: Record<string, (args: Record<string, unknown>) => string> = {
  locate_start: (args) => (args.area ? `Find ${args.area}` : "Use your current location"),
  find_city: (args) => `Find ${args.city}`,
  get_weather: () => "Check Saturday's forecast",
  search_places: (args) => `Search for “${args.query}”`,
  rank_neighborhoods: () => "Cluster venues & check Saturday traffic",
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
  const title = running ? "Planning your day" : "How I planned this";
  const meta = [`${steps.length} ${steps.length === 1 ? "step" : "steps"}`, seconds !== undefined && `${seconds}s`]
    .filter(Boolean)
    .join(" · ");

  return (
    <details
      key={running ? "live" : "done"}
      open={running}
      className="group overflow-hidden rounded-2xl border border-ink/10 bg-paper/90 shadow-xs transition-colors hover:border-ink/15"
    >
      <summary className="flex cursor-pointer list-none items-center gap-3 px-5 py-3.5 select-none">
        <span
          aria-hidden
          className={`size-2.5 shrink-0 rounded-full ${
            running ? "bg-marigold shadow-[0_0_0_4px_rgb(240_176_44/0.25)] motion-safe:animate-pulse" : "bg-park"
          }`}
        />
        <span className="font-display text-[0.95rem] font-semibold tracking-tight">{title}</span>
        {meta && (
          <span className="rounded-full bg-haze px-2.5 py-0.5 text-xs font-medium tabular-nums text-ink-soft">
            {meta}
          </span>
        )}
        <span
          aria-hidden
          className="ml-auto text-lg leading-none text-ink-soft transition-transform duration-200 group-open:rotate-90"
        >
          ›
        </span>
      </summary>
      <ol className="space-y-3 border-t border-ink/8 bg-white/60 px-5 py-4" aria-live="polite">
        {steps.length === 0 && running && (
          <li className="text-sm text-ink-soft">Connecting to the planner…</li>
        )}
        {steps.map((step, i) => (
          <li key={i} className="grid grid-cols-[1.25rem_1fr] gap-x-3 text-sm">
            <StatusIcon result={step.result} />
            <div className="min-w-0">
              <p className="flex flex-wrap items-baseline gap-1.5 font-medium text-ink">
                <span>{step.label}</span>
                <code className="rounded bg-haze px-1.5 py-0.5 text-[11px] font-normal text-ink-soft">{step.tool}</code>
              </p>
              {step.result && (
                <p className={`mt-0.5 text-xs leading-relaxed ${step.result.ok ? "text-ink-soft" : "text-brick"}`}>
                  {step.result.summary}
                </p>
              )}
              {step.thoughts.map((thought) => (
                <p
                  key={thought}
                  className="mt-1.5 line-clamp-2 border-l-2 border-marigold/50 pl-2.5 text-xs italic text-ink-soft"
                >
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
  if (!result) {
    return (
      <span
        aria-label="Running"
        className="mt-1 size-3.5 rounded-full border-2 border-marigold border-t-transparent motion-safe:animate-spin"
      />
    );
  }
  return result.ok ? (
    <span aria-label="Done" className="font-semibold text-park">
      ✓
    </span>
  ) : (
    <span aria-label="Problem" className="font-semibold text-brick">
      ✕
    </span>
  );
}
