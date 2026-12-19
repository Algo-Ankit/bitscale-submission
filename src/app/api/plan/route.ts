import { geminiFromEnv } from "@/lib/agent/gemini";
import { clientKey, trustsPlatformHeaders } from "@/lib/client-ip";
import { createLookupCache } from "@/lib/lookup-cache";
import { planHandler } from "@/lib/plan-handler";
import { checkPlanQuota, planLimitsFromEnv, rateKeySecret, rateStoreFromEnv } from "@/lib/plan-quota";

export const maxDuration = 60;

const store = rateStoreFromEnv(process.env);
const limits = planLimitsFromEnv(process.env);
const onVercel = trustsPlatformHeaders(process.env);
const secret = rateKeySecret(process.env);
const lookups = createLookupCache();

export const POST = planHandler(
  () => ({ llm: geminiFromEnv(), fetchFn: fetch, today: new Date(), cache: lookups }),
  (request) => checkPlanQuota(store, clientKey(request.headers, onVercel), Date.now(), limits, secret),
);
