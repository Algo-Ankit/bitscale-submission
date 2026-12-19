import { describe, expect, it } from "vitest";
import { failedCheckNotice } from "./plan-notice";

describe("failedCheckNotice", () => {
  it("says plainly that a plan did not pass its checks", () => {
    const notice = failedCheckNotice({ total_cost: 10, total_minutes: 60, passed: false, issues: [] });
    expect(notice?.title).toBe("This plan didn't pass all our checks");
    expect(notice?.body).toMatch(/rough draft/);
  });

  it("shows nothing for a plan that passed", () => {
    expect(failedCheckNotice({ total_cost: 10, total_minutes: 60, passed: true, issues: [{ severity: "warning", message: "A little over budget." }] })).toBeUndefined();
  });
});
