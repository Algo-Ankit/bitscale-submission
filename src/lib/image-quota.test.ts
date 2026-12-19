import { describe, expect, it } from "vitest";
import { checkImageQuota, imageLimitsFromEnv } from "./image-quota";
import { memoryStore } from "./plan-quota";

const limits = { perMinute: 2, sitePerMinute: 3 };
const NOW = 1_800_000_000_000;

describe("checkImageQuota", () => {
  it("lets a visitor draw a few previews a minute", async () => {
    const store = memoryStore();
    expect(await checkImageQuota(store, "1.1.1.1", NOW, limits)).toEqual({ ok: true });
    expect(await checkImageQuota(store, "1.1.1.1", NOW, limits)).toEqual({ ok: true });
  });

  it("slows one visitor who asks for too many", async () => {
    const store = memoryStore();
    await checkImageQuota(store, "1.1.1.1", NOW, limits);
    await checkImageQuota(store, "1.1.1.1", NOW, limits);
    const third = await checkImageQuota(store, "1.1.1.1", NOW, limits);
    expect(third).toMatchObject({ ok: false });
    expect(third.ok === false && third.retryAfterSeconds).toBeGreaterThan(0);
    expect(await checkImageQuota(store, "2.2.2.2", NOW, limits)).toEqual({ ok: true });
  });

  it("caps the whole site so many visitors can't run up the bill together", async () => {
    const store = memoryStore();
    for (const ip of ["1.1.1.1", "2.2.2.2", "3.3.3.3"]) expect(await checkImageQuota(store, ip, NOW, limits)).toEqual({ ok: true });
    expect(await checkImageQuota(store, "4.4.4.4", NOW, limits)).toMatchObject({ ok: false });
  });

  it("starts fresh the next minute", async () => {
    const store = memoryStore();
    for (let i = 0; i < 3; i += 1) await checkImageQuota(store, "1.1.1.1", NOW, limits);
    expect(await checkImageQuota(store, "1.1.1.1", NOW + 60_000, limits)).toEqual({ ok: true });
  });

  it("lets previews through when the counter is down, so links still show a card", async () => {
    const broken = { increment: async () => Promise.reject(new Error("down")) };
    expect(await checkImageQuota(broken, "1.1.1.1", NOW, limits)).toEqual({ ok: true });
  });
});

describe("imageLimitsFromEnv", () => {
  it("defaults to generous limits for chat apps that fetch many previews", () => {
    expect(imageLimitsFromEnv({})).toEqual({ perMinute: 120, sitePerMinute: 300 });
  });

  it("takes whole-number overrides and ignores anything else", () => {
    expect(imageLimitsFromEnv({ OG_LIMIT_PER_MINUTE: "5", OG_SITE_LIMIT_PER_MINUTE: "x" })).toEqual({ perMinute: 5, sitePerMinute: 300 });
  });
});
