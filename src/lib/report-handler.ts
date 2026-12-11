import { z } from "zod";

export const REPORT_REASONS = ["closed", "gone", "price"] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

/** A real report is about 60 bytes; anything far past that is not one. */
const MAX_BODY_BYTES = 1024;

const reportSchema = z
  .object({
    place_id: z.string().regex(/^osm:(node|way|relation)\/\d+$/),
    reason: z.enum(REPORT_REASONS),
  })
  .strict();

export interface PlaceReport {
  place_id: string;
  reason: ReportReason;
}

/**
 * Takes a "this place is wrong" report. It keeps only the OpenStreetMap id and one of three reasons:
 * no text, no IP, no cookie, so nothing in it can point back to the person who sent it.
 */
export function reportHandler(record: (report: PlaceReport) => void = (report) => console.info(JSON.stringify({ event: "place_report", ...report }))) {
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
    record(parsed.data);
    return new Response(null, { status: 204 });
  };
}
