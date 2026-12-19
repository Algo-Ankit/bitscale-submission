import { describe, expect, it } from "vitest";
import type { AgentDeps } from "./agent/run-agent";
import { planHandler } from "./plan-handler";

const askingLlm: AgentDeps["llm"] = {
  startSession: () => ({
    send: async () => ({ thoughts: [], toolCalls: [{ name: "ask_user", args: { questions: ["Any interests?"] } }] }),
  }),
};

const deps = (): AgentDeps => ({ llm: askingLlm, fetchFn: fetch, today: new Date("2026-12-09") });

const validBody = {
  preferences: { city: "Bangalore", budget: 2000, available_time: "4 hours", mood: "", interests: [], constraints: [] },
};

function post(body: unknown) {
  return new Request("http://test/api/plan", { method: "POST", body: JSON.stringify(body) });
}

describe("POST /api/plan", () => {
  it("streams agent events as newline-delimited JSON", async () => {
    const response = await planHandler(deps)(post(validBody));

    expect(response.headers.get("Content-Type")).toBe("application/x-ndjson");
    const lines = (await response.text()).trim().split("\n").map((line) => JSON.parse(line));
    expect(lines.map((event) => event.type)).toEqual(["tool_call", "tool_result", "clarify"]);
  });

  it("accepts the assignment's raw preferences JSON without a wrapper", async () => {
    const response = await planHandler(deps)(post(validBody.preferences));

    expect(response.status).toBe(200);
  });

  it("rejects invalid preferences with a readable message", async () => {
    const response = await planHandler(deps)(post({ preferences: { ...validBody.preferences, available_time: "a while" } }));

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "Say how long you're free, e.g. '4 hours'." });
  });

  it("rejects a day that is not a real date, a bad zone, or a day already gone", async () => {
    const send = (extra: object) => planHandler(deps)(post({ preferences: { ...validBody.preferences, ...extra } }));

    expect((await send({ date: "2026-02-30" })).status).toBe(400);
    expect(await (await send({ date: "2026-02-30" })).json()).toEqual({ error: "Pick a real day, e.g. 2026-12-20." });
    expect(await (await send({ timezone: "Mars/Olympus" })).json()).toEqual({ error: "That time zone isn't recognised." });
    expect(await (await send({ date: "2026-12-01" })).json()).toEqual({ error: "Pick today or a later day." });
    expect((await send({ date: "2026-12-14", timezone: "Asia/Kolkata" })).status).toBe(200);
  });

  it("reports a misconfigured server instead of crashing", async () => {
    const broken = () => {
      throw new Error("The server is missing GEMINI_API_KEY.");
    };

    const response = await planHandler(broken)(post(validBody));

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "The server is missing GEMINI_API_KEY." });
  });
  it("accepts an area and a device location", async () => {
    const response = await planHandler(deps)(
      post({ preferences: { ...validBody.preferences, area: "Sector 57", origin: { lat: 28.42, lon: 77.08 } } }),
    );

    expect(response.status).toBe(200);
  });

  it("rejects a location that is not on Earth", async () => {
    const response = await planHandler(deps)(post({ preferences: { ...validBody.preferences, origin: { lat: 120, lon: 77 } } }));

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "Your location must be valid coordinates." });
  });
});
