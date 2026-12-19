import type { PlanCheck } from "./domain";

export interface CheckNotice {
  title: string;
  body: string;
}

export function failedCheckNotice(check: PlanCheck): CheckNotice | undefined {
  if (check.passed) return undefined;
  return {
    title: "This plan didn't pass all our checks",
    body: "We tried a few times but couldn't fix everything. Treat it as a rough draft, or ask for changes and we'll try again.",
  };
}
