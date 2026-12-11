"use client";

import { useEffect, useState } from "react";
import type { AgentEvent } from "@/lib/agent/events";
import { DayArc } from "./day-arc";

type Args = Record<string, unknown>;

const STEP_LABELS: Record<string, (args: Args) => string> = {
  locate_start: (args) => (args.area ? `Find ${args.area}` : "Use your current location"),
  find_city: (args) => `Find ${args.city}`,
  get_weather: () => "Check Saturday's forecast",
  search_places: (args) => `Search for “${args.query}”`,
  rank_neighborhoods: () => "Cluster venues & check Saturday traffic",
  submit_plan: () => "Check budget, time and travel",
  ask_user: () => "Ask you a question",
};

const NOW_LABELS: Record<string, (args: Args) => string> = {
  locate_start: (args) => (args.area ? `Finding ${args.area}` : "Finding where you are"),
  find_city: (args) => `Finding ${args.city} on the map`,
  get_weather: () => "Reading Saturday's forecast, hour by hour",
  search_places: (args) => `Looking for ${args.query}`,
  rank_neighborhoods: () => "Grouping places by neighbourhood and traffic",
  submit_plan: () => "Checking budget, time and travel",
  ask_user: () => "Writing you a question",
};

const UNSHOWN_FINDS = new Set(["submit_plan", "ask_user"]);

interface Step {
  label: string;
  now: string;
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
      steps.push({
        label: STEP_LABELS[event.name]?.(event.args) ?? event.name,
        now: NOW_LABELS[event.name]?.(event.args) ?? event.name,
        tool: event.name,
        thoughts,
      });
      thoughts = [];
    }
    if (event.type === "tool_result") {
      const step = steps.findLast((s) => s.tool === event.name && !s.result);
      if (step) step.result = { ok: event.ok, summary: event.summary };
    }
  }
  return steps;
}

export function planningProgress(events: AgentEvent[]): number {
  if (events.at(-1)?.type === "plan") return 1;
  return 1 - 0.8 ** events.filter((event) => event.type === "tool_result").length;
}

export function AgentTrace({ events, running, seconds }: { events: AgentEvent[]; running: boolean; seconds?: number }) {
  const steps = toSteps(events);
  const progress = planningProgress(events);
  return running ? (
    <LivePlanning steps={steps} progress={progress} />
  ) : (
    <PlanningLog steps={steps} progress={progress} seconds={seconds} />
  );
}

function LivePlanning({ steps, progress }: { steps: Step[]; progress: number }) {
  const running = steps.findLast((step) => !step.result);
  const now = running?.now ?? (steps.length === 0 ? "Waking the planner" : "Deciding what to do next");
  const finds = steps.filter((step) => step.result?.ok && !UNSHOWN_FINDS.has(step.tool));

  return (
    <section className="glass animate-rise overflow-clip" aria-live="polite" aria-label="Planning your day">
      <div className="px-5 pt-5 pb-5 sm:px-6">
        <div className="flex items-center gap-4">
          <DayArc progress={progress} live className="w-24 shrink-0 sm:w-28" />
          <div className="min-w-0">
            <p className="font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-muted">
              Planning your Saturday · <Elapsed />
            </p>
            <p
              key={now}
              className="thinking animate-rise mt-1 font-display text-xl leading-snug font-semibold tracking-tight sm:text-2xl"
            >
              {now}
            </p>
          </div>
        </div>

        <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-ink/8">
          <div className="progress-shimmer h-full rounded-full" style={{ width: `${Math.max(6, progress * 100)}%` }} />
        </div>

        {finds.length > 0 && (
          <ul className="mt-4 flex flex-wrap gap-1.5" aria-label="Found so far">
            {finds.map((step, i) => (
              <li
                key={`${i}-${step.tool}`}
                className="find-chip max-w-full truncate rounded-full bg-white/65 px-3 py-1 text-xs font-medium text-ink shadow-[inset_0_0_0_1px_rgb(255_255_255/0.9)]"
              >
                {step.result?.summary}
              </li>
            ))}
          </ul>
        )}
      </div>
      <StepList steps={steps} />
    </section>
  );
}

function PlanningLog({ steps, progress, seconds }: { steps: Step[]; progress: number; seconds?: number }) {
  const meta = [`${steps.length} ${steps.length === 1 ? "step" : "steps"}`, seconds !== undefined && `${seconds}s`]
    .filter(Boolean)
    .join(" · ");
  return (
    <details className="glass animate-rise group overflow-clip">
      <summary className="flex cursor-pointer list-none items-center gap-4 px-5 py-3.5 select-none">
        <DayArc progress={progress} className="w-20 shrink-0" />
        <span className="font-display text-[1.05rem] font-semibold tracking-tight">How I planned this</span>
        <span className="rounded-full bg-white/50 px-2.5 py-0.5 font-mono text-xs tabular-nums text-muted">{meta}</span>
        <span
          aria-hidden
          className="ml-auto text-lg leading-none text-muted transition-transform duration-200 group-open:rotate-90"
        >
          ›
        </span>
      </summary>
      <StepList steps={steps} />
    </details>
  );
}

function Elapsed() {
  const [ms, setMs] = useState(0);
  useEffect(() => {
    const started = performance.now();
    const timer = setInterval(() => setMs(performance.now() - started), 100);
    return () => clearInterval(timer);
  }, []);
  return <span className="tabular-nums">{(ms / 1000).toFixed(1)}s</span>;
}

function StepList({ steps }: { steps: Step[] }) {
  if (steps.length === 0) return null;
  return (
    <ol className="relative space-y-3 border-t border-white/60 bg-white/25 px-5 py-4 sm:px-6">
      <span
        aria-hidden
        className="absolute top-6 bottom-6 left-[calc(1.25rem+0.4rem)] w-px bg-ink/12 sm:left-[calc(1.5rem+0.4rem)]"
      />
      {steps.map((step, i) => (
        <li key={i} className="animate-rise relative grid grid-cols-[0.8rem_1fr] gap-x-3 text-sm [--rise:6px]">
          <StatusDot result={step.result} />
          <div className="min-w-0">
            <p className="flex flex-wrap items-baseline gap-1.5 font-medium text-ink">
              <span>{step.label}</span>
              <code className="rounded bg-white/50 px-1.5 py-0.5 font-mono text-[11px] font-normal text-muted">{step.tool}</code>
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
  );
}

function StatusDot({ result }: { result?: Step["result"] }) {
  if (!result) {
    return (
      <span aria-label="Running" className="relative mt-1 grid size-3.5 place-items-center">
        <span className="animate-ripple absolute inset-0 rounded-full bg-sun/50" />
        <span className="size-2.5 rounded-full bg-sun" />
      </span>
    );
  }
  return (
    <span
      aria-label={result.ok ? "Done" : "Problem"}
      className={`animate-stamp mt-1 grid size-3.5 place-items-center rounded-full text-[9px] font-bold text-white ${
        result.ok ? "bg-ok" : "bg-alert"
      }`}
    >
      {result.ok ? "✓" : "✕"}
    </span>
  );
}
