import { clientKey, trustsPlatformHeaders } from "@/lib/client-ip";
import { rateKeySecret, rateStoreFromEnv } from "@/lib/plan-quota";
import { allowReport, reportHandler, reportRecorderFromEnv } from "@/lib/report-handler";

const store = rateStoreFromEnv(process.env);
const onVercel = trustsPlatformHeaders(process.env);
const secret = rateKeySecret(process.env);

const handleReport = reportHandler(reportRecorderFromEnv(process.env), (request) =>
  allowReport(store, clientKey(request.headers, onVercel), Date.now(), secret),
);

export async function POST(request: Request): Promise<Response> {
  return handleReport(request);
}
