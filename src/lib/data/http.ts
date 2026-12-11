export const USER_AGENT = "saturday-planner-demo/1.0";
const TIMEOUT_MS = 12_000;

export async function fetchJson<T>(fetchFn: typeof fetch, service: string, url: string, init?: RequestInit): Promise<T> {
  const response = await fetchFn(url, {
    ...init,
    headers: { ...(typeof window === "undefined" && { "User-Agent": USER_AGENT }), ...init?.headers },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`${service} responded ${response.status}`);
  return response.json() as Promise<T>;
}

const NOMINATIM_INTERVAL_MS = process.env.NODE_ENV === "test" ? 0 : 1000;
let nextNominatimSlot = 0;

export function waitForNominatim(): Promise<void> | void {
  const now = Date.now();
  const wait = Math.max(0, nextNominatimSlot - now);
  nextNominatimSlot = now + wait + NOMINATIM_INTERVAL_MS;
  if (wait > 0) return new Promise((resolve) => setTimeout(resolve, wait));
}
