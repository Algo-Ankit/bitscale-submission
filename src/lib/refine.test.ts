import { describe, expect, it } from "vitest";
import { planRequestSchema } from "./domain";
import { MAX_EXCLUDED_PLACES, mergeAnswers, mergeExcluded, REFINE_QUESTION, replaceRequest, retryArgs } from "./refine";

const refine = (answer: string) => ({ question: REFINE_QUESTION, answer });
const ask = (answer: string) => ({ question: "Which area?", answer });

describe("BUG-14: refinements never push out the first answers", () => {
  it("keeps the answers to the planner's questions and trims only older refinements", () => {
    const first = [ask("Indiranagar"), ask("Under 1500")];
    let answers = first;
    for (let i = 1; i <= 8; i++) answers = mergeAnswers(answers, [refine(`change ${i}`)]);
    expect(answers).toHaveLength(6);
    expect(answers.slice(0, 2)).toEqual(first);
    expect(answers.slice(2).map((a) => a.answer)).toEqual(["change 5", "change 6", "change 7", "change 8"]);
  });

  it("keeps the first round and the newest answers when the planner asks many rounds", () => {
    const asks = Array.from({ length: 8 }, (_, i) => ask(`a${i}`));
    const answers = mergeAnswers([], asks);
    expect(answers).toHaveLength(6);
    expect(answers.slice(0, 2).map((a) => a.answer)).toEqual(["a0", "a1"]);
    expect(answers.at(-1)?.answer).toBe("a7");
  });

  it("always keeps the newest refinement even when the questions fill every slot", () => {
    const asks = Array.from({ length: 6 }, (_, i) => ask(`a${i}`));
    const answers = mergeAnswers(asks, [refine("newest")]);
    expect(answers).toHaveLength(6);
    expect(answers.at(-1)).toEqual(refine("newest"));
  });
});

describe("BUG-07: swapped-out places travel as ids", () => {
  const stop = { title: "Lunch", start: "12:00", end: "13:00", estimated_cost: 0, cost_breakdown: [], must_try: [], why: "x", place_id: "N42" };

  it("excludes the venue's id, never the stop's title", () => {
    const place = { id: "N42", name: "Toit" };
    expect(replaceRequest({ stop, place, reason: "" }).exclude).toEqual(["N42"]);
    expect(replaceRequest({ stop, place, reason: "" }).answer).not.toContain("because");
    expect(replaceRequest({ stop: { ...stop, place_id: undefined }, reason: "too loud" }).exclude).toEqual([]);
  });

  it("never sends an id the server didn't confirm, so the request stays valid", () => {
    const { exclude } = replaceRequest({ stop: { title: "Lunch", place_id: "place_7" }, reason: "too loud" });
    expect(exclude).toEqual([]);
    expect(replaceRequest({ stop: { title: "Lunch", place_id: "N9" }, place: { id: "N9", name: "Toit" }, reason: "" }).exclude).toEqual(["N9"]);
    expect(mergeExcluded(["node/1"], ["W2"])).toEqual(["W2"]);
    const body = { preferences: { city: "Bengaluru", budget: 1000, available_time: "4h" }, clarifications: [], exclude_place_ids: mergeExcluded([], exclude) };
    expect(planRequestSchema.safeParse(body).success).toBe(true);
  });

  it("a retry keeps the swapped-out places", () => {
    const request = { preferences: { city: "Pune" }, clarifications: [], exclude_place_ids: ["N1"] };
    expect(retryArgs(request)).toEqual([request.preferences, [], ["N1"]]);
  });

  it("keeps every excluded id once, newest last, up to the cap", () => {
    expect(mergeExcluded(["N1", "N2"], ["N2", "W3"])).toEqual(["N1", "N2", "W3"]);
    const many = Array.from({ length: MAX_EXCLUDED_PLACES + 5 }, (_, i) => `N${i}`);
    const merged = mergeExcluded([], many);
    expect(merged).toHaveLength(MAX_EXCLUDED_PLACES);
    expect(merged.at(-1)).toBe(`N${MAX_EXCLUDED_PLACES + 4}`);
  });
});
