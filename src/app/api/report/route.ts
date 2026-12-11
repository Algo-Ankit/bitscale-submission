import { reportHandler } from "@/lib/report-handler";

const handleReport = reportHandler();

export async function POST(request: Request): Promise<Response> {
  return handleReport(request);
}
