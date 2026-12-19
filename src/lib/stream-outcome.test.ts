import { describe, expect, it } from "vitest";
import type { AgentEvent } from "./agent/events";
import { NETWORK_LOST_MESSAGE, PLANNER_STOPPED_MESSAGE, PLANNER_TIMEOUT_MESSAGE } from "./errors";
import { streamFailureError, unfinishedRunError } from "./stream-outcome";

const thought: AgentEvent = { type: "thought", text: "thinking" };

describe("unfinishedRunError", () => {
  it("reports a stopped run when the stream ends without a plan, question or error", () => {
    expect(unfinishedRunError([thought, { type: "tool_call", name: "find_city", args: {} }])).toEqual({
      type: "error",
      message: PLANNER_STOPPED_MESSAGE,
    });
  });

  it("reports a stopped run when the stream ends with no events at all", () => {
    expect(unfinishedRunError([])).toEqual({ type: "error", message: PLANNER_STOPPED_MESSAGE });
  });

  it("adds nothing when the run ended with a question or an error", () => {
    expect(unfinishedRunError([thought, { type: "clarify", questions: ["Any interests?"] }])).toBeUndefined();
    expect(unfinishedRunError([thought, { type: "plan" } as AgentEvent])).toBeUndefined();
    expect(unfinishedRunError([thought, { type: "error", message: PLANNER_TIMEOUT_MESSAGE }])).toBeUndefined();
  });

  it("never blames the network for a run that stopped early", () => {
    expect(PLANNER_STOPPED_MESSAGE.toLowerCase()).not.toContain("network");
    expect(PLANNER_TIMEOUT_MESSAGE.toLowerCase()).not.toContain("network");
  });
});

describe("streamFailureError", () => {
  it("says the planner stopped when the stream broke after events had arrived", () => {
    expect(streamFailureError([thought])).toEqual({ type: "error", message: PLANNER_STOPPED_MESSAGE });
  });

  it("keeps a finished result when the connection breaks after it arrived", () => {
    expect(streamFailureError([thought, { type: "clarify", questions: ["Any interests?"] }])).toBeUndefined();
  });

  it("blames the connection only when nothing arrived at all", () => {
    expect(streamFailureError([])).toEqual({ type: "error", message: NETWORK_LOST_MESSAGE });
  });
});
