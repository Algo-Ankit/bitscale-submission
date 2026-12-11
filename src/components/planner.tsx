"use client";

import { useRef, useState } from "react";
import type { AgentEvent } from "@/lib/agent/events";
import type { PlanRequest } from "@/lib/domain";
import { readNdjson } from "@/lib/read-ndjson";
import { AgentTrace } from "./agent-trace";
import { ClarifyBox } from "./clarify-box";
import { PlanSkeleton, PlanView } from "./plan-view";
import { type FormValues, PreferencesForm, toFormValues, toPreferences } from "./preferences-form";
import { PRESETS } from "./presets";
import { RefineBar } from "./refine-bar";

type Clarifications = PlanRequest["clarifications"];

const MAX_ANSWERS = 6;
const REFINE_QUESTION = "How should the plan change?";

const HOW_IT_WORKS = [
  "Finds your city on OpenStreetMap",
  "Checks the forecast for this Saturday",
  "Searches real places for each interest",
  "Checks the plan against your budget, time and travel, and revises it until it fits",
];

export function Planner() {
  const [form, setForm] = useState<FormValues>(() => toFormValues(PRESETS[0].preferences));
  const [events, setEvents] = useState<AgentEvent[]>([]);
  const [running, setRunning] = useState(false);
  const [clarifications, setClarifications] = useState<Clarifications>([]);
  const [seconds, setSeconds] = useState<number>();
  const startedAt = useRef(0);
  const results = useRef<HTMLDivElement>(null);

  async function plan(answers: Clarifications) {
    setRunning(true);
    setEvents([]);
    setSeconds(undefined);
    setClarifications(answers);
    startedAt.current = Date.now();
    if (window.matchMedia("(max-width: 1023px)").matches) results.current?.scrollIntoView({ behavior: "smooth" });
    try {
      const response = await fetch("/api/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ preferences: toPreferences(form), clarifications: answers }),
      });
      if (!response.ok || !response.body) {
        const { error } = await response.json();
        setEvents([{ type: "error", message: error }]);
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
  const answer = (more: Clarifications) => plan([...clarifications, ...more].slice(-MAX_ANSWERS));

  return (
    <div className="grid gap-6 lg:grid-cols-[23rem_1fr] lg:items-start">
      <div className="lg:sticky lg:top-6">
        <PreferencesForm values={form} disabled={running} onChange={setForm} onSubmit={() => plan([])} />
      </div>
      <div ref={results} className="scroll-mt-4 space-y-4">
        {events.length === 0 && !running && (
          <section className="rounded-2xl border-2 border-dashed border-ink/15 p-8">
            <h2 className="font-display text-xl font-semibold">Your plan appears here</h2>
            <p className="mt-1 text-ink-soft">Pick an example or fill in the form. Every plan takes about 10 seconds:</p>
            <ol className="mt-5 space-y-3">
              {HOW_IT_WORKS.map((step, i) => (
                <li key={step} className="flex items-center gap-3">
                  <span className="grid size-7 shrink-0 place-items-center rounded-full bg-marigold/30 font-display text-sm font-bold">
                    {i + 1}
                  </span>
                  {step}
                </li>
              ))}
            </ol>
          </section>
        )}
        {(events.length > 0 || running) && <AgentTrace events={events} running={running} seconds={seconds} />}
        {running && <PlanSkeleton />}
        {outcome?.type === "clarify" && (
          <ClarifyBox key={outcome.questions.join()} questions={outcome.questions} onAnswer={answer} />
        )}
        {outcome?.type === "plan" && (
          <>
            <PlanView result={outcome} budget={Number(form.budget)} />
            <RefineBar result={outcome} onRefine={(request) => answer([{ question: REFINE_QUESTION, answer: request }])} />
          </>
        )}
        {outcome?.type === "error" && (
          <p role="alert" className="rounded-2xl border border-brick/20 bg-brick/10 p-5 text-brick">
            {outcome.message}
          </p>
        )}
      </div>
    </div>
  );
}
