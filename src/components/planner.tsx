"use client";

import { useState } from "react";
import type { AgentEvent } from "@/lib/agent/events";
import type { PlanRequest } from "@/lib/domain";
import { readNdjson } from "@/lib/read-ndjson";
import { AgentTrace } from "./agent-trace";
import { ClarifyBox } from "./clarify-box";
import { PlanView } from "./plan-view";
import { type FormValues, PreferencesForm, toFormValues, toPreferences } from "./preferences-form";
import { PRESETS } from "./presets";

type Clarifications = PlanRequest["clarifications"];

export function Planner() {
  const [form, setForm] = useState<FormValues>(() => toFormValues(PRESETS[0].preferences));
  const [events, setEvents] = useState<AgentEvent[]>([]);
  const [running, setRunning] = useState(false);
  const [clarifications, setClarifications] = useState<Clarifications>([]);

  async function plan(answers: Clarifications) {
    setRunning(true);
    setEvents([]);
    setClarifications(answers);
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
    }
  }

  const outcome = events.at(-1);

  return (
    <div className="grid gap-6 lg:grid-cols-[22rem_1fr] lg:items-start">
      <div className="lg:sticky lg:top-6">
        <PreferencesForm values={form} disabled={running} onChange={setForm} onSubmit={() => plan([])} />
      </div>
      <div className="space-y-6">
        {events.length === 0 && !running && (
          <p className="rounded-3xl border-2 border-dashed border-ink/15 p-8 text-lg text-ink-soft">
            Your plan appears here. The agent looks up your city, checks Saturday&apos;s weather, searches real places on
            OpenStreetMap and checks the plan against your budget and time before showing it.
          </p>
        )}
        {(events.length > 0 || running) && <AgentTrace events={events} running={running} />}
        {outcome?.type === "clarify" && (
          <ClarifyBox key={outcome.questions.join()} questions={outcome.questions} onAnswer={(a) => plan([...clarifications, ...a])} />
        )}
        {outcome?.type === "plan" && <PlanView result={outcome} budget={Number(form.budget)} />}
        {outcome?.type === "error" && (
          <p role="alert" className="rounded-3xl bg-brick/10 p-6 text-brick">
            {outcome.message}
          </p>
        )}
      </div>
    </div>
  );
}
