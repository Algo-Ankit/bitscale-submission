import { describe, expect, it } from "vitest";
import { memoryStore } from "./plan-quota";
import { allowReport, type PlaceReport, reportHandler, upstashReports } from "./report-handler";

const post = (body: unknown) =>
  new Request("http://localhost/api/report", { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } });

describe("POST /api/report", () => {
  it("keeps only the place id and the reason", async () => {
    const saved: PlaceReport[] = [];
    const response = await reportHandler((report) => saved.push(report))(post({ place_id: "N42", reason: "closed" }));

    expect(response.status).toBe(204);
    expect(saved).toEqual([{ place_id: "N42", reason: "closed" }]);
  });

  it("refuses anything extra, so free text or contact details never get stored", async () => {
    const saved: PlaceReport[] = [];
    const handle = reportHandler((report) => saved.push(report));

    for (const body of [
      { place_id: "N42", reason: "closed", email: "a@b.c" },
      { place_id: "N42", reason: "it smelled" },
      { place_id: "https://evil.example", reason: "gone" },
      "not json",
    ]) {
      expect((await handle(post(body))).status).toBe(400);
    }
    expect(saved).toEqual([]);
  });

  it("refuses an oversized body before reading it as a report", async () => {
    const saved: PlaceReport[] = [];
    const handle = reportHandler((report) => saved.push(report));
    const padded = new Request("http://test/api/report", {
      method: "POST",
      body: JSON.stringify({ place_id: "N42", reason: "closed" }) + " ".repeat(2000),
    });
    expect((await handle(padded)).status).toBe(413);
    expect(saved).toEqual([]);
  });
});

describe("BUG-10: reports are kept, counted and capped", () => {
  it("takes the planner's real place ids", async () => {
    const saved: PlaceReport[] = [];
    const handle = reportHandler((report) => saved.push(report));
    for (const place_id of ["N42", "W7", "R123456"]) expect((await handle(post({ place_id, reason: "gone" }))).status).toBe(204);
    expect((await handle(post({ place_id: "osm:node/42", reason: "gone" }))).status).toBe(400);
    expect(saved.map((report) => report.place_id)).toEqual(["N42", "W7", "R123456"]);
  });

  it("says the send failed when the report can't be stored", async () => {
    const handle = reportHandler(async () => {
      throw new Error("store down");
    });
    expect((await handle(post({ place_id: "N42", reason: "closed" }))).status).toBe(503);
  });

  it("refuses with 429 when the guard says too many", async () => {
    const saved: PlaceReport[] = [];
    const handle = reportHandler((report) => saved.push(report), async () => false);
    expect((await handle(post({ place_id: "N42", reason: "closed" }))).status).toBe(429);
    expect(saved).toEqual([]);
  });

  it("lets 10 reports a minute through for one person, and 2000 a day for everyone", async () => {
    const store = memoryStore();
    const now = Date.UTC(2026, 11, 20, 10);
    const results = [];
    for (let i = 0; i < 12; i++) results.push(await allowReport(store, "1.2.3.4", now, "secret"));
    expect(results.filter(Boolean)).toHaveLength(10);
    expect(await allowReport(store, "5.6.7.8", now, "secret")).toBe(true);
  });

  it("stores a report in Upstash as one counter per place and reason", async () => {
    const calls: unknown[] = [];
    const fetchFn = (async (_url: string, init?: RequestInit) => {
      calls.push(JSON.parse(String(init?.body)));
      return new Response(JSON.stringify([{ result: 3 }]), { status: 200 });
    }) as typeof fetch;
    await upstashReports({ url: "https://example.upstash.io", token: "t" }, fetchFn)({ place_id: "N42", reason: "closed" });
    expect(calls).toEqual([[["HINCRBY", "place_reports", "N42:closed", "1"]]]);
  });
});
