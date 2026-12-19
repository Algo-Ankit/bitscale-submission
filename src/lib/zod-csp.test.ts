import { globalConfig } from "zod/v4/core";
import { expect, it } from "vitest";
import "./share";

it("BUG-15: Zod never probes new Function, which the policy refuses", () => {
  expect(globalConfig.jitless).toBe(true);
});
