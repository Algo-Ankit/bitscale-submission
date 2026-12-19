import { createHmac, randomBytes } from "node:crypto";

export interface RateStore {
  increment(key: string, ttlMs: number, now: number): Promise<number>;
}

export interface PlanLimits {
  perMinute: number;
  perDay: number;
  dailyCap: number;
}

export type QuotaResult = { ok: true } | { ok: false; status: 429 | 503; message: string; retryAfterSeconds: number };

const DEFAULT_LIMITS: PlanLimits = { perMinute: 6, perDay: 40, dailyCap: 400 };
const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;
const UPSTASH_TIMEOUT_MS = 1500;
const PROCESS_SECRET = randomBytes(32).toString("hex");

export function planLimitsFromEnv(env: Record<string, string | undefined>): PlanLimits {
  return {
    perMinute: wholeNumber(env.PLAN_LIMIT_PER_MINUTE, DEFAULT_LIMITS.perMinute, 1),
    perDay: wholeNumber(env.PLAN_LIMIT_PER_DAY, DEFAULT_LIMITS.perDay, 1),
    dailyCap: wholeNumber(env.PLAN_DAILY_CAP, DEFAULT_LIMITS.dailyCap, 0),
  };
}

function wholeNumber(text: string | undefined, fallback: number, min: number): number {
  if (!text?.trim() || !/^\d+$/.test(text.trim())) return fallback;
  const value = Number(text.trim());
  return Number.isSafeInteger(value) && value >= min ? value : fallback;
}

export function rateKeySecret(env: Record<string, string | undefined>): string {
  return env.RATE_KEY_SECRET?.trim() || env.UPSTASH_REDIS_REST_TOKEN?.trim() || PROCESS_SECRET;
}

export async function checkPlanQuota(
  store: RateStore,
  client: string,
  now: number,
  limits: PlanLimits,
  secret: string = PROCESS_SECRET,
): Promise<QuotaResult> {
  const untilTomorrow = Math.ceil((DAY_MS - (now % DAY_MS)) / 1000);
  if (limits.dailyCap === 0) {
    return { ok: false, status: 503, message: "Planning is paused right now. Please try again later.", retryAfterSeconds: 3600 };
  }

  const who = createHmac("sha256", secret).update(client).digest("hex").slice(0, 32);
  const minute = Math.floor(now / MINUTE_MS);
  const day = Math.floor(now / DAY_MS);

  const perMinute = await store.increment(`plan:m:${minute}:${who}`, MINUTE_MS, now);
  if (perMinute > limits.perMinute) {
    return {
      ok: false,
      status: 429,
      message: "You're planning very fast. Wait a minute and try again.",
      retryAfterSeconds: Math.ceil((MINUTE_MS - (now % MINUTE_MS)) / 1000),
    };
  }

  const perDay = await store.increment(`plan:d:${day}:${who}`, DAY_MS, now);
  if (perDay > limits.perDay) {
    return { ok: false, status: 429, message: "You've used today's plans. Come back tomorrow for more.", retryAfterSeconds: untilTomorrow };
  }

  const everyone = await store.increment(`plan:g:${day}`, DAY_MS, now);
  if (everyone > limits.dailyCap) {
    return { ok: false, status: 503, message: "The planner is full for today. Please try again tomorrow.", retryAfterSeconds: untilTomorrow };
  }
  return { ok: true };
}

export function memoryStore(maxKeys = 10_000) {
  const windows = new Map<string, { count: number; expiresAt: number }>();

  function makeRoom(now: number) {
    for (const [key, window] of windows) if (window.expiresAt <= now) windows.delete(key);
    while (windows.size >= maxKeys) windows.delete(windows.keys().next().value as string);
  }

  return {
    size: () => windows.size,
    async increment(key: string, ttlMs: number, now: number): Promise<number> {
      const current = windows.get(key);
      if (current && current.expiresAt > now) {
        windows.delete(key);
        windows.set(key, current);
        return ++current.count;
      }
      if (current) windows.delete(key);
      if (windows.size >= maxKeys) makeRoom(now);
      windows.set(key, { count: 1, expiresAt: now + ttlMs });
      return 1;
    },
  };
}

export function upstashStore(config: { url: string; token: string }, fetchFn: typeof fetch = fetch): RateStore {
  return {
    async increment(key, ttlMs) {
      const response = await fetchFn(`${config.url.replace(/\/+$/, "")}/pipeline`, {
        method: "POST",
        headers: { Authorization: `Bearer ${config.token}`, "Content-Type": "application/json" },
        body: JSON.stringify([
          ["INCR", key],
          ["PEXPIRE", key, String(ttlMs), "NX"],
        ]),
        signal: AbortSignal.timeout(UPSTASH_TIMEOUT_MS),
      });
      if (!response.ok) throw new Error(`Rate store replied ${response.status}`);
      const replies = (await response.json()) as Array<{ result?: unknown; error?: unknown }>;
      if (!Array.isArray(replies) || replies.length !== 2 || replies.some((reply) => reply?.error !== undefined)) {
        throw new Error("Rate store sent an unexpected reply");
      }
      const count = replies[0]?.result;
      if (typeof count !== "number" || !Number.isSafeInteger(count)) throw new Error("Rate store sent an unexpected reply");
      return count;
    },
  };
}

export function fallbackStore(primary: RateStore, backup: RateStore): RateStore {
  return {
    async increment(key, ttlMs, now) {
      try {
        return await primary.increment(key, ttlMs, now);
      } catch {
        return backup.increment(key, ttlMs, now);
      }
    },
  };
}

export function rateStoreFromEnv(env: Record<string, string | undefined>): RateStore {
  const memory = memoryStore();
  const url = env.UPSTASH_REDIS_REST_URL?.trim();
  const token = env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token || !url.startsWith("https://")) {
    if (env.VERCEL_ENV === "production") {
      console.warn("Plan limits are per server instance. Set UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN to share them.");
    }
    return memory;
  }
  return fallbackStore(upstashStore({ url, token }), memory);
}
