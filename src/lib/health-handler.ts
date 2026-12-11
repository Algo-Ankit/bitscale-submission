export function healthHandler(env: Record<string, string | undefined> = process.env) {
  return (): Response =>
    Response.json(
      { ok: true, configured: Boolean(env.GEMINI_API_KEY?.trim()) },
      { headers: { "Cache-Control": "no-store" } },
    );
}
