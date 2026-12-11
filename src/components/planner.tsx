"use client";

import { useRef, useState } from "react";
import type { AgentEvent } from "@/lib/agent/events";
import type { PlanRequest } from "@/lib/domain";
import { readNdjson } from "@/lib/read-ndjson";
import { AgentTrace } from "./agent-trace";
import { ClarifyBox } from "./clarify-box";
import { DayArc } from "./day-arc";
import { PlanView, type StopFeedback } from "./plan-view";
import { EMPTY_FORM, type FormValues, PreferencesForm, toPreferences } from "./preferences-form";
import { RefineBar } from "./refine-bar";

type Clarifications = PlanRequest["clarifications"];

const MAX_ANSWERS = 6;
const REFINE_QUESTION = "How should the plan change?";

function replaceRequest({ stop, place, reason }: StopFeedback): string {
  const what = place ? `"${stop.title}" at ${place.name}` : `"${stop.title}"`;
  return `Replace ${what}${reason ? ` because: ${reason}` : ""}. Use a different place there and keep the other stops if they still fit.`;
}

function httpErrorMessage(status: number): string {
  if (status === 504) return "The planner timed out (504). Try again or shorten the day.";
  if (status === 502 || status === 503) {
    return `The planner service is temporarily unavailable (${status}). Please try again in a moment.`;
  }
  if (status === 429) return "Too many requests right now (429). Wait a minute and try again.";
  return `Server error (${status}). Please try again.`;
}

export function Planner() {
  const [form, setForm] = useState<FormValues>(EMPTY_FORM);
  const [events, setEvents] = useState<AgentEvent[]>([]);
  const [running, setRunning] = useState(false);
  const [request, setRequest] = useState<PlanRequest>();
  const [seconds, setSeconds] = useState<number>();
  const [runId, setRunId] = useState(0);
  const startedAt = useRef(0);
  const results = useRef<HTMLDivElement>(null);

  async function plan(preferences: PlanRequest["preferences"], clarifications: Clarifications) {
    setRunning(true);
    setEvents([]);
    setSeconds(undefined);
    setRunId((id) => id + 1);
    setRequest({ preferences, clarifications });
    startedAt.current = Date.now();
    if (window.matchMedia("(max-width: 1023px)").matches) results.current?.scrollIntoView({ behavior: "smooth" });
    try {
      const response = await fetch("/api/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ preferences, clarifications }),
      });
      if (!response.ok || !response.body) {
        const data = (await response.json().catch(() => null)) as { error?: unknown } | null;
        const message =
          typeof data?.error === "string" && data.error.trim() ? data.error : httpErrorMessage(response.status);
        setEvents([{ type: "error", message }]);
        return;
      }
      for await (const event of readNdjson<AgentEvent>(response.body)) setEvents((previous) => [...previous, event]);
    } catch {
      setEvents((previous) => [
        ...previous,
        { type: "error", message: "Lost the connection to the planner. Check your network and try again." },
      ]);
    } finally {
      setRunning(false);
      setSeconds(Math.round((Date.now() - startedAt.current) / 1000));
    }
  }

  const outcome = events.at(-1);
  const answer = (more: Clarifications) =>
    request && plan(request.preferences, [...request.clarifications, ...more].slice(-MAX_ANSWERS));

  return (
    <div className="grid gap-6 lg:grid-cols-[24rem_1fr] lg:items-start lg:gap-8">
      <div className="lg:sticky lg:top-20">
        <PreferencesForm values={form} disabled={running} onChange={setForm} onSubmit={() => plan(toPreferences(form), [])} />
      </div>
      <div ref={results} className="min-w-0 scroll-mt-20 space-y-5">
        {events.length === 0 && !running && (
          <section className="animate-rise flex flex-col items-center rounded-2xl border border-dashed border-line bg-paper/70 px-6 py-12 text-center [--delay:300ms] sm:py-16">
            <DayArc progress={0} className="w-44" />
            <h2 className="mt-5 font-display text-2xl font-bold tracking-tight">Your Saturday rises here</h2>
            <p className="mt-2 max-w-sm text-sm leading-relaxed text-muted">
              Tell me how you feel, or tap an example. Real places, Saturday&apos;s forecast and your budget, in about
              ten seconds.
            </p>
          </section>
        )}
        {(events.length > 0 || running) && <AgentTrace events={events} running={running} seconds={seconds} />}
        {outcome?.type === "clarify" && (
          <ClarifyBox key={`${runId}-${outcome.questions.join()}`} questions={outcome.questions} onAnswer={answer} />
        )}
        {outcome?.type === "plan" && (
          <>
            <PlanView
              key={`${runId}-${outcome.plan.headline}`}
              result={outcome}
              budget={request?.preferences.budget ?? 0}
              city={request?.preferences.city}
              onFeedback={(feedback) => answer([{ question: REFINE_QUESTION, answer: replaceRequest(feedback) }])}
            />
            <RefineBar
              key={`refine-${runId}-${outcome.plan.headline}`}
              result={outcome}
              onRefine={(nextRequest) => answer([{ question: REFINE_QUESTION, answer: nextRequest }])}
            />
          </>
        )}
        {outcome?.type === "error" && (
          <div
            role="alert"
            className="animate-rise flex items-start gap-3 rounded-2xl border border-alert/25 bg-alert/8 p-5 text-sm text-alert"
          >
            <span aria-hidden className="mt-0.5 font-bold">
              !
            </span>
            <p className="leading-relaxed font-medium">{outcome.message}</p>
          </div>
        )}
      </div>
    </div>
  );
}
