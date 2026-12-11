import { describe, expect, it } from "vitest";
import { type PlaceReport, reportHandler } from "./report-handler";

const post = (body: unknown) =>
  new Request("http://localhost/api/report", { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } });

describe("POST /api/report", () => {
  it("keeps only the place id and the reason", async () => {
    const saved: PlaceReport[] = [];
    const response = await reportHandler((report) => saved.push(report))(post({ place_id: "osm:node/42", reason: "closed" }));

    expect(response.status).toBe(204);
    expect(saved).toEqual([{ place_id: "osm:node/42", reason: "closed" }]);
  });

  it("refuses anything extra, so free text or contact details never get stored", async () => {
    const saved: PlaceReport[] = [];
    const handle = reportHandler((report) => saved.push(report));

    for (const body of [
      { place_id: "osm:node/42", reason: "closed", email: "a@b.c" },
      { place_id: "osm:node/42", reason: "it smelled" },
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
      body: JSON.stringify({ place_id: "osm:node/42", reason: "closed" }) + " ".repeat(2000),
    });
    expect((await handle(padded)).status).toBe(413);
    expect(saved).toEqual([]);
  });
});
