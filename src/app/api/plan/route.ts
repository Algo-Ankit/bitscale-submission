import { geminiFromEnv } from "@/lib/agent/gemini";
import { planHandler } from "@/lib/plan-handler";

export const maxDuration = 60;

export const POST = planHandler(() => ({ llm: geminiFromEnv(), fetchFn: fetch, today: new Date() }));
