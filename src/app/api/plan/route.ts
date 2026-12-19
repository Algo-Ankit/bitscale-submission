import { geminiFromEnv } from "@/lib/agent/gemini";
import { clientKey, trustsPlatformHeaders } from "@/lib/client-ip";
import { planHandler } from "@/lib/plan-handler";
import { checkPlanQuota, planLimitsFromEnv, rateKeySecret, rateStoreFromEnv } from "@/lib/plan-quota";

export const maxDuration = 60;

const store = rateStoreFromEnv(process.env);
const limits = planLimitsFromEnv(process.env);
const onVercel = trustsPlatformHeaders(process.env);
const secret = rateKeySecret(process.env);

export const POST = planHandler(
  () => ({ llm: geminiFromEnv(), fetchFn: fetch, today: new Date() }),
  (request) => checkPlanQuota(store, clientKey(request.headers, onVercel), Date.now(), limits, secret),
);
