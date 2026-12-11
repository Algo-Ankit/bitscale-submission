import type { AgentEvent } from "@/lib/agent/events";
import { DayArc } from "./day-arc";

const STEP_LABELS: Record<string, (args: Record<string, unknown>) => string> = {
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

function dayProgress(steps: Step[], running: boolean, events: AgentEvent[]): number {
  if (!running && events.at(-1)?.type === "plan") return 1;
  const finished = steps.filter((step) => step.result).length;
  return 1 - 0.8 ** finished;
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
      className="animate-rise group overflow-hidden rounded-2xl border border-line bg-paper shadow-[0_8px_28px_rgb(28_36_48/0.05)] transition-colors hover:border-ink/15"
    >
      <summary className="flex cursor-pointer list-none items-center gap-4 px-5 py-3.5 select-none">
        <DayArc progress={dayProgress(steps, running, events)} live={running} className="w-20 shrink-0" />
        <span className="font-display text-[1.05rem] font-semibold tracking-tight">{title}</span>
        {meta && (
          <span className="rounded-full bg-paper-2 px-2.5 py-0.5 font-mono text-xs tabular-nums text-muted">{meta}</span>
        )}
        <span
          aria-hidden
          className="ml-auto text-lg leading-none text-muted transition-transform duration-200 group-open:rotate-90"
        >
          ›
        </span>
      </summary>
      <ol className="space-y-3 border-t border-line bg-white/50 px-5 py-4" aria-live="polite">
        {steps.length === 0 && running && <li className="animate-rise text-sm text-muted">Waking the planner…</li>}
        {steps.map((step, i) => (
          <li key={i} className="animate-rise grid grid-cols-[1.25rem_1fr] gap-x-3 text-sm [--rise:6px]">
            <StatusIcon result={step.result} />
            <div className="min-w-0">
              <p className="flex flex-wrap items-baseline gap-1.5 font-medium text-ink">
                <span>{step.label}</span>
                <code className="rounded bg-paper-2 px-1.5 py-0.5 font-mono text-[11px] font-normal text-muted">
                  {step.tool}
                </code>
              </p>
              {step.result && (
                <p
                  className={`animate-rise mt-0.5 text-xs leading-relaxed [--rise:4px] ${step.result.ok ? "text-muted" : "text-alert"}`}
                >
                  {step.result.summary}
                </p>
              )}
              {step.thoughts.map((thought) => (
                <p key={thought} className="mt-1.5 line-clamp-2 border-l-2 border-sun/60 pl-2.5 text-xs italic text-muted">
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
      <span aria-label="Running" className="relative mt-1 grid size-3.5 place-items-center">
        <span className="animate-ripple absolute inset-0 rounded-full bg-sun/50" />
        <span className="size-2.5 rounded-full bg-sun" />
      </span>
    );
  }
  return result.ok ? (
    <span aria-label="Done" className="animate-stamp font-semibold text-ok">
      ✓
    </span>
  ) : (
    <span aria-label="Problem" className="animate-stamp font-semibold text-alert">
      ✕
    </span>
  );
}
