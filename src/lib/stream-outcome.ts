import type { AgentEvent } from "./agent/events";
import { NETWORK_LOST_MESSAGE, PLANNER_STOPPED_MESSAGE } from "./errors";

const FINAL_TYPES = new Set<AgentEvent["type"]>(["plan", "clarify", "error"]);

export function unfinishedRunError(events: readonly AgentEvent[]): AgentEvent | undefined {
  const last = events.at(-1);
  return last && FINAL_TYPES.has(last.type) ? undefined : { type: "error", message: PLANNER_STOPPED_MESSAGE };
}

export function streamFailureError(received: readonly AgentEvent[]): AgentEvent {
  return { type: "error", message: received.length > 0 ? PLANNER_STOPPED_MESSAGE : NETWORK_LOST_MESSAGE };
}
