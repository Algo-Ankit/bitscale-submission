import { describe, expect, it } from "vitest";
import { healthHandler } from "./health-handler";

describe("GET /api/health", () => {
  it("reports configured=true without leaking the API key", async () => {
    const secret = "AIza-fake-secret-key-12345";
    const response = healthHandler({ GEMINI_API_KEY: secret })();

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    const raw = await response.text();
    expect(raw).not.toContain(secret);
    expect(JSON.parse(raw)).toEqual({ ok: true, configured: true });
  });

  it("reports configured=false when GEMINI_API_KEY is missing or blank", async () => {
    for (const env of [{}, { GEMINI_API_KEY: "" }, { GEMINI_API_KEY: "   " }]) {
      const response = healthHandler(env)();
      expect(response.status).toBe(200);
      expect(response.headers.get("Cache-Control")).toBe("no-store");
      expect(await response.json()).toEqual({ ok: true, configured: false });
    }
  });
});
