import { describe, expect, it } from "vitest";
import { MAX_EXCLUDED_PLACES, mergeAnswers, mergeExcluded, REFINE_QUESTION, replaceRequest } from "./refine";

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
    expect(replaceRequest({ stop, reason: "" }).exclude).toEqual(["N42"]);
    expect(replaceRequest({ stop, reason: "" }).answer).not.toContain("because");
    expect(replaceRequest({ stop: { ...stop, place_id: undefined }, reason: "too loud" }).exclude).toEqual([]);
  });

  it("keeps every excluded id once, newest last, up to the cap", () => {
    expect(mergeExcluded(["N1", "N2"], ["N2", "W3"])).toEqual(["N1", "N2", "W3"]);
    const many = Array.from({ length: MAX_EXCLUDED_PLACES + 5 }, (_, i) => `N${i}`);
    const merged = mergeExcluded([], many);
    expect(merged).toHaveLength(MAX_EXCLUDED_PLACES);
    expect(merged.at(-1)).toBe(`N${MAX_EXCLUDED_PLACES + 4}`);
  });
});
