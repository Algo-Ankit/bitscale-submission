"use client";

import { useRef, useState } from "react";
import type { AgentEvent } from "@/lib/agent/events";
import type { PlanRequest } from "@/lib/domain";
import { planIsNight } from "@/lib/paper-tint";
import { readNdjson } from "@/lib/read-ndjson";
import { mergeAnswers, mergeExcluded, REFINE_QUESTION, replaceRequest, retryArgs } from "@/lib/refine";
import { moodOf } from "@/lib/sky";
import { streamFailureError, unfinishedRunError } from "@/lib/stream-outcome";
import { clockMinutes, parseDuration } from "@/lib/time";
import { AgentTrace, planningProgress } from "./agent-trace";
import { ClarifyBox } from "./clarify-box";
import { DayArc } from "./day-arc";
import { PlanView, type StopFeedback } from "./plan-view";
import { EMPTY_FORM, type FormValues, PreferencesForm, toPreferences, withPlanDay } from "./preferences-form";
import { RefineBar } from "./refine-bar";
import { RequestCard } from "./request-card";
import { ShareBar } from "./share-bar";
import { Sky, type SkyProps } from "./sky";

type Clarifications = PlanRequest["clarifications"];

const DEFAULT_START_HOUR = 10;

function httpErrorMessage(status: number): string {
  if (status === 504) return "The planner timed out (504). Try again or shorten the day.";
  if (status === 502 || status === 503) {
    return `The planner service is temporarily unavailable (${status}). Please try again in a moment.`;
  }
  if (status === 429) return "Too many requests right now (429). Wait a minute and try again.";
  return `Server error (${status}). Please try again.`;
}

interface DayWish {
  mood: string;
  start_time?: string;
  available_time: string;
}

function skyFor(wish: DayWish, events: AgentEvent[], running: boolean): SkyProps {
  const mood = moodOf(wish.mood);
  const outcome = events.at(-1);
  if (outcome?.type === "plan") {
    const { stops } = outcome.plan;
    const marks = stops.map((stop) => clockMinutes(stop.start) / 60);
    const last = stops.at(-1);
    return {
      hour: marks[0] ?? DEFAULT_START_HOUR,
      mood,
      weather: outcome.weather,
      window: last ? { from: marks[0], to: clockMinutes(last.end) / 60 } : undefined,
      marks,
      lit: 1,
      followStops: true,
    };
  }
  const from = wish.start_time ? clockMinutes(wish.start_time) / 60 : DEFAULT_START_HOUR;
  const minutes = parseDuration(wish.available_time);
  const span = minutes ? { from, to: from + minutes / 60 } : undefined;
  const progress = running ? planningProgress(events) : 0;
  return {
    hour: span ? from + (span.to - from) * progress : from,
    mood,
    window: span,
    marks: [],
    lit: progress,
    followStops: false,
  };
}

export function Planner() {
  const [form, setForm] = useState<FormValues>(EMPTY_FORM);
  const [preview, setPreview] = useState<FormValues>();
  const [events, setEvents] = useState<AgentEvent[]>([]);
  const [running, setRunning] = useState(false);
  const [request, setRequest] = useState<PlanRequest>();
  const [seconds, setSeconds] = useState<number>();
  const [runId, setRunId] = useState(0);
  const [editing, setEditing] = useState(true);
  const [night, setNight] = useState(false);
  const startedAt = useRef(0);
  const results = useRef<HTMLDivElement>(null);
  const formColumn = useRef<HTMLDivElement>(null);
  const fromForm = useRef(false);

  async function plan(preferences: PlanRequest["preferences"], clarifications: Clarifications, exclude_place_ids: string[] = []) {
    setRunning(true);
    setEvents([]);
    setSeconds(undefined);
    setRunId((id) => id + 1);
    setRequest({ preferences, clarifications, exclude_place_ids });
    startedAt.current = Date.now();
    // Fold the form after a plan from the form, or when it was folded already; never hide edits in progress.
    const fold = fromForm.current || !editing;
    fromForm.current = false;
    const top = results.current?.getBoundingClientRect().top;
    const phone = window.matchMedia("(max-width: 1023px)").matches;
    if (top !== undefined && (phone || top < 0 || top > window.innerHeight * 0.6)) {
      results.current?.scrollIntoView({ behavior: "smooth" });
    }
    const received: AgentEvent[] = [];
    try {
      const response = await fetch("/api/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ preferences, clarifications, exclude_place_ids }),
      });
      if (!response.ok || !response.body) {
        const data = (await response.json().catch(() => null)) as { error?: unknown } | null;
        const message =
          typeof data?.error === "string" && data.error.trim() ? data.error : httpErrorMessage(response.status);
        setEvents([{ type: "error", message }]);
        return;
      }
      for await (const event of readNdjson<AgentEvent>(response.body)) {
        received.push(event);
        setEvents((previous) => [...previous, event]);
        if (event.type === "plan") {
          if (fold) setEditing(false);
          setNight(planIsNight(skyFor(preferences, [event], false).window));
        }
      }
      const unfinished = unfinishedRunError(received);
      if (unfinished) setEvents((previous) => [...previous, unfinished]);
    } catch {
      const failed = streamFailureError(received);
      if (failed) setEvents((previous) => [...previous, failed]);
    } finally {
      setRunning(false);
      setSeconds(Math.round((Date.now() - startedAt.current) / 1000));
    }
  }

  const outcome = events.at(-1);
  const answer = (more: Clarifications, exclude: string[] = []) =>
    request && plan(request.preferences, mergeAnswers(request.clarifications, more), mergeExcluded(request.exclude_place_ids, exclude));

  const wish = (running || events.length > 0) && request ? request.preferences : (preview ?? form);
  const folded = !editing && request !== undefined;

  function edit() {
    setEditing(true);
    requestAnimationFrame(() => {
      formColumn.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      formColumn.current?.querySelector<HTMLInputElement>("input")?.focus({ preventScroll: true });
    });
  }

  return (
    <div className={`grid gap-6 lg:items-start lg:gap-8 ${folded ? "lg:grid-cols-[19rem_1fr]" : "lg:grid-cols-[27rem_1fr]"}`}>
      <Sky {...skyFor(wish, events, running)} night={night} />
      <div ref={formColumn} className={`min-w-0 scroll-mt-24 ${folded ? "lg:sticky lg:top-24" : ""}`}>
        {folded && request && (
          <div className="hidden lg:block">
            <RequestCard request={request} disabled={running} onEdit={edit} />
          </div>
        )}
        <div className={folded ? "lg:hidden" : undefined}>
          <PreferencesForm
            values={form}
            disabled={running}
            onChange={setForm}
            onPreview={setPreview}
            onSubmit={() => {
              setNight(false);
              fromForm.current = true;
              plan(withPlanDay(toPreferences(form)), []);
            }}
          />
        </div>
      </div>
      <div ref={results} className="min-w-0 scroll-mt-20 space-y-5">
        {events.length === 0 && !running && (
          <section className="glass animate-rise flex flex-col items-center px-6 py-12 text-center [--delay:300ms] sm:py-16 lg:sticky lg:top-24 lg:py-24">
            <DayArc progress={0} className="w-44" />
            <h2 className="mt-5 font-display text-2xl font-semibold tracking-[-0.01em]">Your day appears here</h2>
            <p className="mt-2 max-w-sm text-sm leading-relaxed text-muted">
              Pick a city and how long you have, or tap an example. Real places, that day&apos;s forecast and your
              budget, in about ten seconds.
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
              people={request?.preferences.people ?? 1}
              share={
                <ShareBar
                  result={outcome}
                  budget={request?.preferences.budget ?? 0}
                  people={request?.preferences.people ?? 1}
                  city={request?.preferences.city}
                />
              }
              onFeedback={(feedback: StopFeedback) => {
                const replace = replaceRequest(feedback);
                answer([{ question: REFINE_QUESTION, answer: replace.answer }], replace.exclude);
              }}
            />
            <RefineBar
              key={`refine-${runId}-${outcome.plan.headline}`}
              result={outcome}
              onRefine={(nextRequest, exclude) => answer([{ question: REFINE_QUESTION, answer: nextRequest }], exclude)}
            />
          </>
        )}
        {outcome?.type === "error" && (
          <div role="alert" className="glass animate-rise flex items-start gap-3.5 p-5 sm:p-6">
            <svg aria-hidden viewBox="0 0 20 20" className="mt-1 size-5 shrink-0 text-accent-text" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
              <circle cx="10" cy="10" r="7.5" />
              <path d="M10 6v4.5M10 13.6v.1" />
            </svg>
            <div className="min-w-0 space-y-1.5">
              <p className="font-display text-lg font-semibold text-ink">That plan didn&apos;t come through</p>
              <p className="text-[0.95rem] leading-relaxed text-ink-2">{outcome.message}</p>
              {request && !running && (
                <button
                  type="button"
                  onClick={() => plan(...retryArgs(request))}
                  className="btn btn-secondary btn-sm mt-2"
                >
                  Try again
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
