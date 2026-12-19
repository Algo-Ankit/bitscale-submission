import { describe, expect, it } from "vitest";
import { dietFromText, resolveDiet } from "./diet";

describe("BUG-08: diet from what people type", () => {
  it.each([
    [["non-vegetarian is fine"], undefined],
    [["non veg ok"], undefined],
    [["nonveg"], undefined],
    [["not vegan"], undefined],
    [["I'm not vegetarian"], undefined],
    [["vegetarian not needed"], undefined],
    [["avoid crowds"], undefined],
    [["vegetarian"], "vegetarian"],
    [["pure veg only"], "vegetarian"],
    [["veg food"], "vegetarian"],
    [["no meat"], "vegetarian"],
    [["vegan"], "vegan"],
    [["Jain food, no onion garlic"], "jain"],
    [["eggetarian"], "eggetarian"],
    [["not vegan", "vegetarian"], "vegetarian"],
    [["veg and non-veg both"], undefined],
    [["mix of veg & non veg"], undefined],
    [["veg/non-veg options"], undefined],
    [["not pure veg"], undefined],
    [["no veg restriction"], undefined],
    [["vegetarian friends"], "vegetarian"],
    [["pure veg, no non-veg"], "vegetarian"],
    [["strictly no non veg"], "vegetarian"],
    [["without non-veg"], "vegetarian"],
    [["veg and non-veg both fine"], undefined],
  ])("%j reads as %s", (constraints, diet) => {
    expect(dietFromText(constraints)).toBe(diet);
  });

  it("a picked option wins over the text, and 'any' means no diet rule", () => {
    expect(resolveDiet("vegan", ["non-veg ok"])).toBe("vegan");
    expect(resolveDiet("jain", [])).toBe("jain");
    expect(resolveDiet("any", ["vegetarian"])).toBeUndefined();
    expect(resolveDiet(undefined, ["vegetarian"])).toBe("vegetarian");
  });
});
