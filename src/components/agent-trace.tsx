import type { AgentEvent } from "@/lib/agent/events";

const STEP_LABELS: Record<string, (args: Record<string, unknown>) => string> = {
  find_city: (args) => `Finding ${args.city}`,
  get_weather: () => "Checking Saturday's weather",
  search_places: (args) => `Searching for ${args.query}`,
  submit_plan: () => "Checking the plan against your budget, time and travel",
  ask_user: () => "Asking you a question",
};

export function AgentTrace({ events, running }: { events: AgentEvent[]; running: boolean }) {
  return (
    <details open className="rounded-3xl bg-white/60 p-5">
      <summary className="cursor-pointer font-display text-lg font-semibold">
        What the agent did {running && <span className="ml-1 inline-block size-2 animate-pulse rounded-full bg-marigold" />}
      </summary>
      <ol className="mt-3 space-y-2 text-sm" aria-live="polite">
        {events.map((event, i) => (
          <TraceRow key={i} event={event} />
        ))}
      </ol>
    </details>
  );
}

function TraceRow({ event }: { event: AgentEvent }) {
  switch (event.type) {
    case "thought":
      return <li className="line-clamp-3 pl-4 italic text-ink-soft">{event.text.replaceAll("**", "")}</li>;
    case "tool_call":
      return (
        <li className="font-medium">
          {STEP_LABELS[event.name]?.(event.args) ?? event.name}
          <code className="ml-2 text-xs text-ink-soft">{event.name}</code>
        </li>
      );
    case "tool_result":
      return (
        <li className={`pl-4 ${event.ok ? "text-park" : "text-brick"}`}>
          {event.ok ? "✓" : "✕"} {event.summary}
        </li>
      );
    default:
      return null;
  }
}
