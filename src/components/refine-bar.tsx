"use client";

import { useState } from "react";
import type { AgentEvent } from "@/lib/agent/events";

type PlanEvent = Extract<AgentEvent, { type: "plan" }>;

function suggestions({ plan, check, places }: PlanEvent): { label: string; request: string }[] {
  const venues = plan.stops.flatMap((stop) => places[stop.place_id ?? ""]?.name ?? []);
  return [
    {
      label: "Cheaper",
      request: `Make it cheaper: the last plan cost ${check.total_cost}; aim for about ${Math.round(check.total_cost * 0.6)}.`,
    },
    { label: "More relaxed", request: "Make it more relaxed: the fewest stops allowed and longer, seated stays." },
    { label: "Indoors only", request: "Keep every stop indoors." },
    ...(venues.length > 0 ? [{ label: "Different places", request: `Use different places from: ${venues.join(", ")}.` }] : []),
  ];
}

export function RefineBar({ result, onRefine }: { result: PlanEvent; onRefine(request: string): void }) {
  const [text, setText] = useState("");

  return (
    <section
      className="animate-fade-up rounded-2xl border border-ink/10 bg-paper p-5 shadow-[0_6px_24px_rgb(26_40_54/0.05)] sm:p-6"
      aria-label="Adjust this plan"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-display text-base font-semibold tracking-tight">Adjust this plan</h3>
        <p className="text-xs text-ink-soft">Re-runs the planner with your tweaks</p>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {suggestions(result).map(({ label, request }) => (
          <button
            key={label}
            type="button"
            onClick={() => onRefine(request)}
            className="rounded-full border border-ink/12 bg-haze/70 px-3.5 py-1.5 text-sm font-medium text-ink transition-colors hover:border-marigold/70 hover:bg-amber-wash"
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
          className="min-w-0 flex-1 rounded-xl border border-ink/15 bg-white px-3.5 py-2 text-sm placeholder:text-ink-soft/45 transition-colors hover:border-ink/30 focus:border-ink/40 focus:outline-none focus:ring-2 focus:ring-marigold/50"
        />
        <button
          type="submit"
          className="shrink-0 rounded-full bg-ink px-5 py-2 font-display text-sm font-semibold text-white transition-all hover:bg-ink/90 active:scale-[0.99]"
        >
          Replan
        </button>
      </form>
    </section>
  );
}
