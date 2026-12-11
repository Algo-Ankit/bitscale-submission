import { describe, expect, it } from "vitest";
import { activeSection } from "./sections";

describe("activeSection", () => {
  it("picks the last section whose top has passed the reading line", () => {
    expect(activeSection([-900, -200, 150, 800], 250)).toBe(2);
    expect(activeSection([-900, -200, 400, 800], 250)).toBe(1);
  });

  it("stays on the first section before any has reached the line", () => {
    expect(activeSection([300, 900], 250)).toBe(0);
  });

  it("picks the last section once the page is scrolled to the bottom", () => {
    expect(activeSection([-900, -200, 400, 800], 250, true)).toBe(3);
  });
});
