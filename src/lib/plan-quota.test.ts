import { describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import { checkPlanQuota, fallbackStore, memoryStore, planLimitsFromEnv, type RateStore, rateStoreFromEnv, upstashStore } from "./plan-quota";

const limits = { perMinute: 2, perDay: 3, dailyCap: 5 };
const noon = Date.UTC(2026, 11, 19, 12, 0, 30);

describe("planLimitsFromEnv", () => {
  it("uses defaults when nothing is set", () => {
    expect(planLimitsFromEnv({})).toEqual({ perMinute: 0, perDay: 0, dailyCap: 400 });
  });

  it("reads whole numbers and ignores junk, negatives and fractions", () => {
    expect(planLimitsFromEnv({ PLAN_LIMIT_PER_MINUTE: "3", PLAN_LIMIT_PER_DAY: "-1", PLAN_DAILY_CAP: "abc" })).toEqual({
      perMinute: 3,
      perDay: 0,
      dailyCap: 400,
    });
    expect(planLimitsFromEnv({ PLAN_LIMIT_PER_MINUTE: "2.5", PLAN_DAILY_CAP: " " }).perMinute).toBe(0);
    expect(planLimitsFromEnv({ PLAN_LIMIT_PER_DAY: "25" }).perDay).toBe(25);
  });

  it("lets the owner pause planning with a cap of zero", () => {
    expect(planLimitsFromEnv({ PLAN_DAILY_CAP: "0" }).dailyCap).toBe(0);
  });
});

describe("checkPlanQuota", () => {
  it("allows up to the per-minute limit, then blocks until the next minute", async () => {
    const store = memoryStore();
    expect((await checkPlanQuota(store, "a", noon, limits)).ok).toBe(true);
    expect((await checkPlanQuota(store, "a", noon, limits)).ok).toBe(true);

    const blocked = await checkPlanQuota(store, "a", noon, limits);
    expect(blocked).toEqual({ ok: false, status: 429, retryAfterSeconds: 30, message: expect.stringContaining("minute") });

    expect((await checkPlanQuota(store, "a", noon + 30_000, limits)).ok).toBe(true);
  });

  it("blocks a person for the rest of the UTC day once their daily limit is used", async () => {
    const store = memoryStore();
    for (let minute = 0; minute < 3; minute++) expect((await checkPlanQuota(store, "a", noon + minute * 60_000, limits)).ok).toBe(true);

    const blocked = await checkPlanQuota(store, "a", noon + 10 * 60_000, limits);
    expect(blocked).toMatchObject({ ok: false, status: 429, message: expect.stringContaining("tomorrow") });
    expect(blocked.ok === false && blocked.retryAfterSeconds).toBe(11 * 3600 + 49 * 60 + 30);

    expect((await checkPlanQuota(store, "a", Date.UTC(2026, 11, 20, 0, 0, 1), limits)).ok).toBe(true);
  });

  it("keeps people apart", async () => {
    const store = memoryStore();
    await checkPlanQuota(store, "a", noon, limits);
    await checkPlanQuota(store, "a", noon, limits);
    expect((await checkPlanQuota(store, "b", noon, limits)).ok).toBe(true);
  });

  it("stops everyone once the global daily cap is reached", async () => {
    const store = memoryStore();
    for (const who of ["a", "b", "c", "d", "e"]) expect((await checkPlanQuota(store, who, noon, limits)).ok).toBe(true);

    expect(await checkPlanQuota(store, "f", noon, limits)).toMatchObject({ ok: false, status: 503, message: expect.stringContaining("tomorrow") });
  });

  it("refuses every run while paused", async () => {
    expect(await checkPlanQuota(memoryStore(), "a", noon, { ...limits, dailyCap: 0 })).toMatchObject({
      ok: false,
      status: 503,
      message: expect.stringContaining("paused"),
    });
  });

  it("never puts the raw address in a store key", async () => {
    const keys: string[] = [];
    const spy: RateStore = { increment: async (key) => (keys.push(key), 1) };
    await checkPlanQuota(spy, "203.0.113.9", noon, limits);
    expect(keys.length).toBeGreaterThan(0);
    expect(keys.join(" ")).not.toContain("203.0.113.9");
  });

  it("counts concurrent requests from one person correctly", async () => {
    const store = memoryStore();
    const results = await Promise.all([1, 2, 3, 4].map(() => checkPlanQuota(store, "a", noon, limits)));
    expect(results.filter((result) => result.ok)).toHaveLength(2);
  });
});

describe("per-person limits switched off", () => {
  it("lets one person plan as much as they like while the site cap still holds", async () => {
    const store = memoryStore();
    const open = { perMinute: 0, perDay: 0, dailyCap: 5 };
    for (let run = 0; run < 5; run++) expect((await checkPlanQuota(store, "a", noon, open)).ok).toBe(true);
    expect(await checkPlanQuota(store, "a", noon, open)).toMatchObject({ ok: false, status: 503 });
  });

  it("counts nothing per person when both limits are off", async () => {
    const keys: string[] = [];
    const spy: RateStore = { increment: async (key) => (keys.push(key), 1) };
    await checkPlanQuota(spy, "a", noon, { perMinute: 0, perDay: 0, dailyCap: 5 });
    expect(keys).toEqual([expect.stringMatching(/^plan:g:/)]);
  });
});

describe("memoryStore", () => {
  it("forgets a window once it expires", async () => {
    const store = memoryStore();
    expect(await store.increment("k", 1000, 0)).toBe(1);
    expect(await store.increment("k", 1000, 500)).toBe(2);
    expect(await store.increment("k", 1000, 1000)).toBe(1);
  });

  it("holds a bounded number of keys", async () => {
    const store = memoryStore(3);
    for (const key of ["a", "b", "c", "d"]) await store.increment(key, 60_000, 0);
    expect(store.size()).toBeLessThanOrEqual(3);
  });
});

describe("upstashStore", () => {
  it("increments and sets expiry in one pipeline call", async () => {
    const fetchFn = vi.fn(async () => Response.json([{ result: 4 }, { result: 1 }]));
    const store = upstashStore({ url: "https://example.upstash.io", token: "secret" }, fetchFn as unknown as typeof fetch);

    expect(await store.increment("k", 60_000, 0)).toBe(4);
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://example.upstash.io/pipeline");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer secret");
    expect(JSON.parse(init.body as string)).toEqual([
      ["INCR", "k"],
      ["PEXPIRE", "k", "60000", "NX"],
    ]);
  });

  it("throws on a bad reply so the caller can fall back", async () => {
    const bad = upstashStore({ url: "https://x.upstash.io", token: "t" }, (async () => new Response("nope", { status: 500 })) as typeof fetch);
    await expect(bad.increment("k", 1000, 0)).rejects.toThrow();
    const odd = upstashStore({ url: "https://x.upstash.io", token: "t" }, (async () => Response.json([{ error: "ERR" }])) as typeof fetch);
    await expect(odd.increment("k", 1000, 0)).rejects.toThrow();
  });
});

describe("fallbackStore", () => {
  it("uses the backup when the primary fails, so limits never switch off", async () => {
    const broken: RateStore = { increment: async () => Promise.reject(new Error("down")) };
    const store = fallbackStore(broken, memoryStore());
    expect(await store.increment("k", 1000, 0)).toBe(1);
    expect(await store.increment("k", 1000, 0)).toBe(2);
  });
});

describe("memoryStore eviction", () => {
  it("keeps a busy key when room runs out", async () => {
    const store = memoryStore(3);
    await store.increment("busy", 60_000, 0);
    for (const key of ["a", "b", "c", "d"]) {
      await store.increment(key, 60_000, 0);
      await store.increment("busy", 60_000, 0);
    }
    expect(await store.increment("busy", 60_000, 0)).toBe(6);
  });
});

describe("store keys", () => {
  it("does not use a plain hash of the address that anyone could reverse", async () => {
    const keys: string[] = [];
    const spy: RateStore = { increment: async (key) => (keys.push(key), 1) };
    await checkPlanQuota(spy, "1.2.3.4", noon, limits);
    const plain = createHash("sha256").update("1.2.3.4").digest("hex").slice(0, 32);
    expect(keys.join(" ")).not.toContain(plain);
  });
});

describe("upstash expiry", () => {
  it("rejects a reply where the expiry was not set", async () => {
    const store = upstashStore({ url: "https://x.upstash.io", token: "t" }, (async () => Response.json([{ result: 1 }, { error: "ERR syntax" }])) as typeof fetch);
    await expect(store.increment("k", 1000, 0)).rejects.toThrow();
  });
});

describe("rateStoreFromEnv", () => {
  it("warns once in production when limits are only per instance, without leaking values", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    rateStoreFromEnv({ VERCEL_ENV: "production", UPSTASH_REDIS_REST_TOKEN: "secret" });
    expect(warn).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(warn.mock.calls)).not.toContain("secret");
    warn.mockClear();
    rateStoreFromEnv({ VERCEL_ENV: "production", UPSTASH_REDIS_REST_URL: "https://x.upstash.io", UPSTASH_REDIS_REST_TOKEN: "t" });
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });
});
