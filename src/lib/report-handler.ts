import "./zod-setup";
import { createHmac } from "node:crypto";
import { z } from "zod";
import type { RateStore } from "./plan-quota";
import { PLACE_ID } from "./refine";

export const REPORT_REASONS = ["closed", "gone", "price"] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

/** A real report is about 60 bytes; anything far past that is not one. */
const MAX_BODY_BYTES = 1024;
const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;
const PER_PERSON_PER_MINUTE = 10;
const EVERYONE_PER_DAY = 2000;
const UPSTASH_TIMEOUT_MS = 1500;
const REPORTS_KEY = "place_reports";

const reportSchema = z
  .object({
    place_id: z.string().regex(PLACE_ID),
    reason: z.enum(REPORT_REASONS),
  })
  .strict();

export interface PlaceReport {
  place_id: string;
  reason: ReportReason;
}

export type ReportRecorder = (report: PlaceReport) => unknown;
export type ReportGuard = (request: Request) => Promise<boolean>;

const logReport: ReportRecorder = (report) => console.info(JSON.stringify({ event: "place_report", ...report }));

/**
 * Takes a "this place is wrong" report. It keeps only the place id and one of three reasons:
 * no text, no IP, no cookie, so nothing in it can point back to the person who sent it.
 */
export function reportHandler(record: ReportRecorder = logReport, guard?: ReportGuard) {
  return async (request: Request): Promise<Response> => {
    if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) return Response.json({ ok: false }, { status: 413 });
    const text = await request.text().catch(() => "");
    if (text.length > MAX_BODY_BYTES) return Response.json({ ok: false }, { status: 413 });
    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      body = undefined;
    }
    const parsed = reportSchema.safeParse(body);
    if (!parsed.success) return Response.json({ ok: false }, { status: 400 });
    if (guard && !(await guard(request).catch(() => false))) return Response.json({ ok: false }, { status: 429 });
    try {
      await record(parsed.data);
    } catch {
      return Response.json({ ok: false }, { status: 503 });
    }
    return new Response(null, { status: 204 });
  };
}

/** At most 10 reports a minute from one person and 2000 a day from everyone. */
export async function allowReport(store: RateStore, client: string, now: number, secret: string): Promise<boolean> {
  const who = createHmac("sha256", secret).update(client).digest("hex").slice(0, 32);
  const minute = Math.floor(now / MINUTE_MS);
  const day = Math.floor(now / DAY_MS);
  if ((await store.increment(`report:m:${minute}:${who}`, MINUTE_MS, now)) > PER_PERSON_PER_MINUTE) return false;
  return (await store.increment(`report:g:${day}`, DAY_MS, now)) <= EVERYONE_PER_DAY;
}

/** One counter per place and reason in an Upstash hash, so the same report sent many times is one row with a count. */
export function upstashReports(config: { url: string; token: string }, fetchFn: typeof fetch = fetch): ReportRecorder {
  return async ({ place_id, reason }) => {
    const response = await fetchFn(`${config.url.replace(/\/+$/, "")}/pipeline`, {
      method: "POST",
      headers: { Authorization: `Bearer ${config.token}`, "Content-Type": "application/json" },
      body: JSON.stringify([["HINCRBY", REPORTS_KEY, `${place_id}:${reason}`, "1"]]),
      signal: AbortSignal.timeout(UPSTASH_TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`Report store replied ${response.status}`);
    const replies = (await response.json()) as Array<{ result?: unknown; error?: unknown }>;
    if (!Array.isArray(replies) || replies[0]?.error !== undefined) throw new Error("Report store sent an unexpected reply");
  };
}

/** Upstash when it is set up, otherwise the server log. */
export function reportRecorderFromEnv(env: Record<string, string | undefined>): ReportRecorder {
  const url = env.UPSTASH_REDIS_REST_URL?.trim();
  const token = env.UPSTASH_REDIS_REST_TOKEN?.trim();
  return url && token && url.startsWith("https://") ? upstashReports({ url, token }) : logReport;
}
