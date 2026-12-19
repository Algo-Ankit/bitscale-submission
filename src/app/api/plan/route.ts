import { geminiFromEnv } from "@/lib/agent/gemini";
import { clientKey } from "@/lib/client-ip";
import { planHandler } from "@/lib/plan-handler";
import { checkPlanQuota, planLimitsFromEnv, rateStoreFromEnv } from "@/lib/plan-quota";

export const maxDuration = 60;

const store = rateStoreFromEnv(process.env);
const limits = planLimitsFromEnv(process.env);
const onVercel = process.env.VERCEL === "1";

export const POST = planHandler(
  () => ({ llm: geminiFromEnv(), fetchFn: fetch, today: new Date() }),
  (request) => checkPlanQuota(store, clientKey(request.headers, onVercel), Date.now(), limits),
);
