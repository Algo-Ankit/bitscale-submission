import type { Weather } from "../data/weather";
import type { Place, Plan, PlanCheck } from "../domain";

export type AgentEvent =
  | { type: "thought"; text: string }
  | { type: "tool_call"; name: string; args: Record<string, unknown> }
  | { type: "tool_result"; name: string; ok: boolean; summary: string }
  | { type: "clarify"; questions: string[] }
  | { type: "plan"; plan: Plan; check: PlanCheck; places: Record<string, Place>; weather?: Weather }
  | { type: "error"; message: string };
