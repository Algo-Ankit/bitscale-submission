import type { AgentEvent } from "./agent/events";
import { PLANNER_STOPPED_MESSAGE } from "./errors";

const FINAL_TYPES = new Set<AgentEvent["type"]>(["plan", "clarify", "error"]);

export function unfinishedRunError(events: readonly AgentEvent[]): AgentEvent | undefined {
  const last = events.at(-1);
  return last && FINAL_TYPES.has(last.type) ? undefined : { type: "error", message: PLANNER_STOPPED_MESSAGE };
}
