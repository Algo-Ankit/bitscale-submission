import { describe, expect, it } from "vitest";
import { MAX_PEOPLE, parsePeople } from "./domain";

describe("group size from the form", () => {
  it("reads a typed count", () => {
    expect(parsePeople("4")).toBe(4);
    expect(parsePeople("2.6")).toBe(3);
  });

  it("falls back to one person for empty or nonsense input", () => {
    for (const text of ["", "  ", "0", "-3", "lots"]) expect(parsePeople(text)).toBe(1);
  });

  it("caps very large groups", () => {
    expect(parsePeople("500")).toBe(MAX_PEOPLE);
  });
});
