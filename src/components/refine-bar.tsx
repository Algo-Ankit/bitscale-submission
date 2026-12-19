"use client";

import { useState } from "react";
import type { AgentEvent } from "@/lib/agent/events";

type PlanEvent = Extract<AgentEvent, { type: "plan" }>;

function suggestions({ plan, check, places }: PlanEvent): { label: string; request: string; exclude?: string[] }[] {
  const venues = plan.stops.flatMap((stop) => places[stop.place_id ?? ""]?.name ?? []);
  const venueIds = plan.stops.flatMap((stop) => (stop.place_id && places[stop.place_id] ? [stop.place_id] : []));
  return [
    {
      label: "Cheaper",
      request: `Make it cheaper: the last plan cost ${check.total_cost}; aim for about ${Math.round(check.total_cost * 0.6)}.`,
    },
    { label: "More relaxed", request: "Make it more relaxed: the fewest stops allowed and longer, seated stays." },
    { label: "Indoors only", request: "Keep every stop indoors." },
    ...(venues.length > 0 ? [{ label: "Different places", request: `Use different places from: ${venues.join(", ")}.`, exclude: venueIds }] : []),
  ];
}

export function RefineBar({ result, onRefine }: { result: PlanEvent; onRefine(request: string, exclude?: string[]): void }) {
  const [text, setText] = useState("");

  return (
    <section
      className="glass animate-rise p-5 sm:p-6"
      aria-label="Adjust this plan"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-display text-base font-semibold tracking-tight">Adjust this plan</h3>
        <p className="text-xs text-muted">Re-runs the planner with your tweaks</p>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {suggestions(result).map(({ label, request, exclude }) => (
          <button
            key={label}
            type="button"
            onClick={() => onRefine(request, exclude)}
            className="rounded-full border border-ink/12 bg-white/35 px-3.5 py-1.5 text-sm font-medium text-ink transition-[background-color,border-color,transform] hover:border-sun/70 hover:bg-white/50 active:scale-[0.97]"
          >
            {label}
          </button>
        ))}
      </div>
      <form
        className="mt-3.5 flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (text.trim()) {
            onRefine(text.trim());
            setText("");
          }
        }}
      >
        <input
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="Or say what to change, e.g. start after lunch or add a bookstore"
          aria-label="What to change"
          className="min-w-0 flex-1 rounded-xl border border-ink/15 bg-white/70 px-3.5 py-2 text-sm placeholder:text-muted/45 transition-colors hover:border-ink/30 focus:border-ink/40 focus:outline-none focus:ring-2 focus:ring-sun/50"
        />
        <button
          type="submit"
          className="shrink-0 rounded-full bg-ink px-5 py-2 font-display text-sm font-semibold text-white transition-all hover:bg-ink/90 active:scale-[0.97]"
        >
          Replan
        </button>
      </form>
    </section>
  );
}
