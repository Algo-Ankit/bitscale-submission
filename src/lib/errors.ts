export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

const BUSY_STATUSES = new Set([429, 503]);

export function plannerFailureMessage(error: unknown): string {
  const status = (error as { status?: unknown } | null)?.status;
  return typeof status === "number" && BUSY_STATUSES.has(status)
    ? "The planner is busy right now. Try again in a minute."
    : "The AI planner failed. Please try again.";
}
