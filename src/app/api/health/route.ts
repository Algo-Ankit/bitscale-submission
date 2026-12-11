import { connection } from "next/server";
import { healthHandler } from "@/lib/health-handler";

const handleHealth = healthHandler();

export async function GET(): Promise<Response> {
  await connection();
  return handleHealth();
}
