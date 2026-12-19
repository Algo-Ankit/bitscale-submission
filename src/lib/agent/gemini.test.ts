import { afterEach, describe, expect, it, vi } from "vitest";
import { geminiFromEnv } from "./gemini";

describe("gemini session", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("keeps the system prompt and tools on every message while passing the abort signal", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-key");
    const bodies: { systemInstruction?: unknown; tools?: { functionDeclarations: { name: string }[] }[] }[] = [];
    const signals: (AbortSignal | null | undefined)[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: unknown, init?: RequestInit) => {
        bodies.push(JSON.parse(String(init?.body)));
        signals.push(init?.signal);
        return Response.json({ candidates: [{ content: { role: "model", parts: [{ text: "ok" }] } }] });
      }),
    );
    const controller = new AbortController();
    const session = geminiFromEnv().startSession("SYSTEM PROMPT", [{ name: "find_city", description: "d", parameters: { type: "object" } }]);

    await session.send("hi", controller.signal);
    await session.send("again", controller.signal);

    expect(bodies).toHaveLength(2);
    for (const body of bodies) {
      expect(JSON.stringify(body.systemInstruction)).toContain("SYSTEM PROMPT");
      expect(body.tools?.[0].functionDeclarations[0].name).toBe("find_city");
    }
    controller.abort();
    expect(signals.every((signal) => signal?.aborted)).toBe(true);
  });
});
