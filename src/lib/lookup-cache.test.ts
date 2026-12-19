import { describe, expect, it } from "vitest";
import { createLookupCache, lookupKey } from "./lookup-cache";

const HOUR = 60 * 60 * 1000;

function counter<T>(value: () => T) {
  let calls = 0;
  return {
    load: async () => {
      calls++;
      return value();
    },
    calls: () => calls,
  };
}

describe("lookup cache", () => {
  it("answers a repeat lookup from memory", async () => {
    const cache = createLookupCache();
    const source = counter(() => [{ name: "Bengaluru" }]);

    const first = await cache.get("city", ["bangalore"], source.load);
    const second = await cache.get("city", ["bangalore"], source.load);

    expect(second).toEqual(first);
    expect(source.calls()).toBe(1);
  });

  it("keeps different kinds and keys apart", async () => {
    const cache = createLookupCache();
    const source = counter(() => ["x"]);

    await cache.get("city", ["paris"], source.load);
    await cache.get("area", ["paris"], source.load);
    await cache.get("city", ["paris", "france"], source.load);

    expect(source.calls()).toBe(3);
  });

  it("looks up again once an entry is older than its kind allows", async () => {
    let now = 0;
    const cache = createLookupCache({ now: () => now });
    const source = counter(() => ({ date: "2026-12-26" }));

    await cache.get("weather", ["2026-12-26", 12.97, 77.59], source.load);
    now += 29 * 60 * 1000;
    await cache.get("weather", ["2026-12-26", 12.97, 77.59], source.load);
    now += 2 * 60 * 1000;
    await cache.get("weather", ["2026-12-26", 12.97, 77.59], source.load);

    expect(source.calls()).toBe(2);
  });

  it("keeps places for hours and cities for a day", async () => {
    let now = 0;
    const cache = createLookupCache({ now: () => now });
    const places = counter(() => ["cafe"]);
    const cities = counter(() => ["city"]);

    await cache.get("places", ["cafe"], places.load);
    await cache.get("city", ["x"], cities.load);
    now += 5 * HOUR;
    await cache.get("places", ["cafe"], places.load);
    await cache.get("city", ["x"], cities.load);
    now += 2 * HOUR;
    await cache.get("places", ["cafe"], places.load);
    await cache.get("city", ["x"], cities.load);

    expect(places.calls()).toBe(2);
    expect(cities.calls()).toBe(1);
  });

  it("does not keep failures or empty answers", async () => {
    const cache = createLookupCache();
    let fail = true;
    const flaky = counter(() => {
      if (fail) throw new Error("down");
      return ["ok"];
    });
    const empty = counter(() => []);
    const nothing = counter(() => undefined);

    await expect(cache.get("places", ["a"], flaky.load)).rejects.toThrow("down");
    fail = false;
    await expect(cache.get("places", ["a"], flaky.load)).resolves.toEqual(["ok"]);
    await cache.get("places", ["b"], empty.load);
    await cache.get("places", ["b"], empty.load);
    await cache.get("area", ["c"], nothing.load);
    await cache.get("area", ["c"], nothing.load);

    expect(flaky.calls()).toBe(2);
    expect(empty.calls()).toBe(2);
    expect(nothing.calls()).toBe(2);
  });

  it("does not keep an answer its caller marks as partial", async () => {
    const cache = createLookupCache();
    const source = counter(() => ["photon only"]);

    await cache.get("city", ["pune"], source.load, () => false);
    await cache.get("city", ["pune"], source.load);

    expect(source.calls()).toBe(2);
  });

  it("loads again for a request that joined a shared lookup which then fails", async () => {
    const cache = createLookupCache();
    let reject!: (error: Error) => void;
    const first = cache.get("city", ["pune"], () => new Promise<string[]>((_, r) => (reject = r)));
    const second = cache.get("city", ["pune"], async () => ["fresh"]);
    reject(new Error("aborted"));

    await expect(first).rejects.toThrow("aborted");
    await expect(second).resolves.toEqual(["fresh"]);
    await expect(cache.get("city", ["pune"], async () => ["unused"])).resolves.toEqual(["fresh"]);
  });

  it("never hands a joined request a partial answer that was not kept", async () => {
    const cache = createLookupCache();
    let resolve!: (value: string[]) => void;
    const first = cache.get("city", ["pune"], () => new Promise<string[]>((r) => (resolve = r)), () => false);
    const second = cache.get("city", ["pune"], async () => ["complete"]);
    resolve(["partial"]);

    await expect(first).resolves.toEqual(["partial"]);
    await expect(second).resolves.toEqual(["complete"]);
  });

  it("shares one lookup between requests made at the same time", async () => {
    const cache = createLookupCache();
    const source = counter(() => ["park"]);

    const [a, b] = await Promise.all([cache.get("places", ["park"], source.load), cache.get("places", ["park"], source.load)]);

    expect(a).toEqual(b);
    expect(source.calls()).toBe(1);
  });

  it("hands out copies, so one plan cannot change what the next one gets", async () => {
    const cache = createLookupCache();
    const load = async () => [{ name: "Cubbon Park", details: { fee: "no" } }];

    const first = await cache.get("places", ["park"], load);
    first[0].name = "Changed";
    first[0].details.fee = "yes";
    first.push({ name: "Extra", details: { fee: "no" } });
    const second = await cache.get("places", ["park"], load);

    expect(second).toEqual([{ name: "Cubbon Park", details: { fee: "no" } }]);
  });

  it("forgets the least recently used entry when full", async () => {
    const cache = createLookupCache({ maxEntries: 2 });
    const source = counter(() => ["x"]);

    await cache.get("places", ["a"], source.load);
    await cache.get("places", ["b"], source.load);
    await cache.get("places", ["a"], source.load);
    await cache.get("places", ["c"], source.load);
    await cache.get("places", ["a"], source.load);
    await cache.get("places", ["b"], source.load);

    expect(source.calls()).toBe(4);
    expect(cache.size()).toBe(2);
  });

  it("skips the cache for an overly long key", async () => {
    const cache = createLookupCache();
    const source = counter(() => ["x"]);
    const long = "a".repeat(400);

    await cache.get("places", [long], source.load);
    await cache.get("places", [long], source.load);

    expect(source.calls()).toBe(2);
    expect(cache.size()).toBe(0);
  });
});

describe("lookupKey", () => {
  it("ignores case and extra spaces in text", () => {
    expect(lookupKey(["  Live   Music "])).toBe(lookupKey(["live music"]));
  });

  it("keeps numbers exact", () => {
    expect(lookupKey([12.9768, 2])).not.toBe(lookupKey([12.9769, 2]));
  });
});
