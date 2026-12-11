"use client";

import { useState } from "react";
import type { AgentEvent } from "@/lib/agent/events";

type PlanEvent = Extract<AgentEvent, { type: "plan" }>;

function suggestions({ plan, check, places }: PlanEvent): { label: string; request: string }[] {
  const venues = plan.stops.flatMap((stop) => places[stop.place_id ?? ""]?.name ?? []);
  return [
    { label: "Cheaper", request: `Make it cheaper: the last plan cost ${check.total_cost}; aim for about ${Math.round(check.total_cost * 0.6)}.` },
    { label: "More relaxed", request: "Make it more relaxed: the fewest stops allowed and longer, seated stays." },
    { label: "Indoors only", request: "Keep every stop indoors." },
    ...(venues.length > 0 ? [{ label: "Different places", request: `Use different places from: ${venues.join(", ")}.` }] : []),
  ];
}

export function RefineBar({ result, onRefine }: { result: PlanEvent; onRefine(request: string): void }) {
  const [text, setText] = useState("");
  return (
    <section className="rounded-2xl border border-ink/10 bg-white p-5" aria-label="Adjust this plan">
      <h3 className="font-display font-semibold">Adjust this plan</h3>
      <div className="mt-3 flex flex-wrap gap-2">
        {suggestions(result).map(({ label, request }) => (
          <button
            key={label}
            type="button"
            onClick={() => onRefine(request)}
            className="rounded-full border border-ink/15 px-3 py-1.5 text-sm hover:border-ink/40 hover:bg-haze"
          >
            {label}
          </button>
        ))}
      </div>
      <form
        className="mt-3 flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (text.trim()) onRefine(text.trim());
        }}
      >
        <input
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="Or say what to change, e.g. start after lunch"
          aria-label="What to change"
          className="min-w-0 flex-1 rounded-lg border border-ink/15 px-3 py-2 text-sm placeholder:text-ink-soft/60"
        />
        <button type="submit" className="rounded-full bg-ink px-4 py-2 text-sm font-semibold text-white hover:bg-ink/90">
          Replan
        </button>
      </form>
    </section>
  );
}
