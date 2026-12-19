import type { Weather } from "../data/weather";
import type { Place, Plan, PlanCheck, StartPoint } from "../domain";

export type AgentEvent =
  | { type: "thought"; text: string }
  | { type: "tool_call"; name: string; args: Record<string, unknown> }
  | { type: "tool_result"; name: string; ok: boolean; summary: string }
  | { type: "clarify"; questions: string[] }
  | {
      type: "plan";
      plan: Plan;
      check: PlanCheck;
      places: Record<string, Place>;
      date?: string;
      weather?: Weather;
      start?: StartPoint;
      country_code?: string;
    }
  | { type: "error"; message: string };
