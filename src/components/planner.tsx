"use client";

import { useRef, useState } from "react";
import type { AgentEvent } from "@/lib/agent/events";
import type { PlanRequest } from "@/lib/domain";
import { readNdjson } from "@/lib/read-ndjson";
import { AgentTrace } from "./agent-trace";
import { ClarifyBox } from "./clarify-box";
import { PlanSkeleton, PlanView, type StopFeedback } from "./plan-view";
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

const HOW_IT_WORKS = [
  {
    title: "Locates your city & neighborhood",
    detail: "Resolves real places via OpenStreetMap and asks if the city is ambiguous.",
  },
  {
    title: "Reads Saturday's hour-by-hour weather",
    detail: "Moves you indoors for rain or heat, and times clear skies around sunset.",
  },
  {
    title: "Curates local stops, dishes & costs",
    detail: "Surfaces what each spot is known for, what to order, and an itemized cost receipt.",
  },
  {
    title: "Verifies budget, pace & walking routes",
    detail: "Checks every constraint in code and maps the walking path between stops.",
  },
];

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
          <section className="rounded-2xl border border-ink/10 bg-paper/90 p-6 shadow-[0_8px_28px_rgb(26_40_54/0.05)] sm:p-8">
            <p className="text-xs font-semibold uppercase tracking-wider text-ink-soft">Ready when you are</p>
            <h2 className="mt-1 font-display text-2xl font-bold tracking-tight">Your Saturday itinerary appears here</h2>
            <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-ink-soft">
              Type your own plans on the left or click an example chip to test drive. Every plan uses real venues and
              takes about 10 seconds.
            </p>
            <ol className="mt-6 grid gap-3 sm:grid-cols-2">
              {HOW_IT_WORKS.map((step, i) => (
                <li
                  key={step.title}
                  className="flex items-start gap-3 rounded-xl border border-ink/8 bg-white/80 p-3.5"
                >
                  <span className="grid size-7 shrink-0 place-items-center rounded-full bg-amber-wash font-display text-sm font-bold text-ink ring-1 ring-marigold/40">
                    {i + 1}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-ink">{step.title}</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-ink-soft">{step.detail}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>
        )}
        {(events.length > 0 || running) && <AgentTrace events={events} running={running} seconds={seconds} />}
        {running && <PlanSkeleton />}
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
            className="animate-fade-up flex items-start gap-3 rounded-2xl border border-brick/25 bg-brick/8 p-5 text-sm text-brick"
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
