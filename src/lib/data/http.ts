export const USER_AGENT = "saturday-planner-demo/1.0";
const TIMEOUT_MS = 12_000;

export async function fetchJson<T>(fetchFn: typeof fetch, service: string, url: string, init?: RequestInit): Promise<T> {
  const response = await fetchFn(url, {
    ...init,
    headers: { "User-Agent": USER_AGENT, ...init?.headers },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`${service} responded ${response.status}`);
  return response.json() as Promise<T>;
}
