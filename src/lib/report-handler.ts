import { z } from "zod";

export const REPORT_REASONS = ["closed", "gone", "price"] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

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
    const body = await request.json().catch(() => undefined);
    const parsed = reportSchema.safeParse(body);
    if (!parsed.success) return Response.json({ ok: false }, { status: 400 });
    record(parsed.data);
    return new Response(null, { status: 204 });
  };
}
