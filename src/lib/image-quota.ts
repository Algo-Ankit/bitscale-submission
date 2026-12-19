import { createHmac } from "node:crypto";
import type { RateStore } from "./plan-quota";

export interface ImageLimits {
  perMinute: number;
  sitePerMinute: number;
}

export type ImageQuotaResult = { ok: true } | { ok: false; retryAfterSeconds: number };

const DEFAULT_LIMITS: ImageLimits = { perMinute: 120, sitePerMinute: 300 };
const MINUTE_MS = 60_000;

export function imageLimitsFromEnv(env: Record<string, string | undefined>): ImageLimits {
  return {
    perMinute: positiveWhole(env.OG_LIMIT_PER_MINUTE, DEFAULT_LIMITS.perMinute),
    sitePerMinute: positiveWhole(env.OG_SITE_LIMIT_PER_MINUTE, DEFAULT_LIMITS.sitePerMinute),
  };
}

function positiveWhole(text: string | undefined, fallback: number): number {
  const trimmed = text?.trim();
  if (!trimmed || !/^\d+$/.test(trimmed)) return fallback;
  const value = Number(trimmed);
  return Number.isSafeInteger(value) && value > 0 ? value : fallback;
}

export async function checkImageQuota(
  store: RateStore,
  client: string,
  now: number,
  limits: ImageLimits,
  secret = "outplan-og",
): Promise<ImageQuotaResult> {
  const minute = Math.floor(now / MINUTE_MS);
  const retryAfterSeconds = Math.ceil((MINUTE_MS - (now % MINUTE_MS)) / 1000);
  const who = createHmac("sha256", secret).update(client).digest("hex").slice(0, 32);
  try {
    if ((await store.increment(`og:m:${minute}:${who}`, MINUTE_MS, now)) > limits.perMinute) {
      return { ok: false, retryAfterSeconds };
    }
    if ((await store.increment(`og:g:${minute}`, MINUTE_MS, now)) > limits.sitePerMinute) {
      return { ok: false, retryAfterSeconds };
    }
  } catch {
    return { ok: true };
  }
  return { ok: true };
}
