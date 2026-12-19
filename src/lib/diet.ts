export const DIETS = ["any", "vegetarian", "vegan", "jain", "eggetarian"] as const;
export type Diet = (typeof DIETS)[number];
export type DietRule = Exclude<Diet, "any">;

const NEGATED =
  /\bnon[\s-]?veg\w*|\bnot\s+(?:a\s+|strictly\s+|pure\s+)?(?:vegan|vegetarian|veggie|veg)\b|\b(?:vegan|vegetarian|veggie|veg)\s+(?:is\s+)?not\s+(?:needed|required|necessary)\b|\bno\s+(?:veg|vegetarian|vegan|diet)\s+(?:restrictions?|needs?|preferences?)\b/g;
const MIXED = /\bnon[\s-]?veg/;
const NO_NON_VEG = /\b(?:no|without|avoid|zero|not)\s+non[\s-]?veg\w*/g;

const READS: [RegExp, DietRule][] = [
  [/\bvegan\b/, "vegan"],
  [/\bjain\b/, "jain"],
  [/\b(?:vegetarian|veggie|veg|no\s+meat)\b/, "vegetarian"],
  [/\beggi?tarian\b|\beggetarian\b/, "eggetarian"],
];

/** A diet rule from free text. Any mention of non-veg means a mixed group, so no rule; "not vegan" and the like are ignored. Used only when no diet was picked. */
export function dietFromText(constraints: string[]): DietRule | undefined {
  const raw = constraints.join(" ; ").toLowerCase().replace(NO_NON_VEG, " vegetarian ");
  if (MIXED.test(raw)) return undefined;
  const text = raw.replace(NEGATED, " ");
  return READS.find(([pattern]) => pattern.test(text))?.[1];
}

/** The picked option wins; "any" means no diet rule; with nothing picked, fall back to the typed constraints. */
export function resolveDiet(picked: Diet | undefined, constraints: string[]): DietRule | undefined {
  if (picked === "any") return undefined;
  return picked ?? dietFromText(constraints);
}

/** Which OpenStreetMap tag confirms the diet, and how to name it to people. */
export function dietTag(diet: DietRule): { tag: string; label: string; strict: "vegan" | "vegetarian" } {
  if (diet === "vegan") return { tag: "diet:vegan", label: "vegan", strict: "vegan" };
  if (diet === "jain") return { tag: "diet:jain", label: "Jain", strict: "vegetarian" };
  if (diet === "eggetarian") return { tag: "diet:vegetarian", label: "eggetarian", strict: "vegetarian" };
  return { tag: "diet:vegetarian", label: "vegetarian", strict: "vegetarian" };
}
