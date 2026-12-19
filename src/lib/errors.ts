export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export const PLANNER_TIMEOUT_MESSAGE = "This plan took too long to put together. Please try again, or ask for something simpler.";
export const PLANNER_STOPPED_MESSAGE = "The planner stopped before it finished. Please try again.";
export const NETWORK_LOST_MESSAGE = "Lost the connection to the planner. Check your network and try again.";

const BUSY_STATUSES = new Set([429, 503]);

export function plannerFailureMessage(error: unknown): string {
  const status = (error as { status?: unknown } | null)?.status;
  return typeof status === "number" && BUSY_STATUSES.has(status)
    ? "The planner is busy right now. Try again in a minute."
    : "The AI planner failed. Please try again.";
}
