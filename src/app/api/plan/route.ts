import { geminiFromEnv } from "@/lib/agent/gemini";
import { planHandler } from "@/lib/plan-handler";

// Planning can take a few minutes on a slow day; the agent stops itself at 200 seconds, well inside this.
export const maxDuration = 300;

export const POST = planHandler(() => ({ llm: geminiFromEnv(), fetchFn: fetch, today: new Date() }));
