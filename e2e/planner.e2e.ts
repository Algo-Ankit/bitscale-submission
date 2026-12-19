import { CHEAPER_PLAN, CLARIFY, DAY_PLAN, NIGHT_PLAN, TRACE } from "./fixtures";
import { expect, expectPlan, fillRequired, submitPlan, test } from "./support";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
});

test("an example fills the form and plans a day from the stream", async ({ page, planApi }) => {
  planApi.reply([...TRACE, DAY_PLAN]);
  await page.getByRole("button", { name: "Tired foodie in Bangalore" }).click();
  await expect(page.getByLabel("City")).toHaveValue("Bangalore");
  await submitPlan(page);

  await expectPlan(page, DAY_PLAN.plan.headline);
  for (const stop of DAY_PLAN.plan.stops) {
    await expect(page.getByRole("button", { name: new RegExp(stop.title) })).toBeVisible();
  }
  const [body] = planApi.bodies();
  expect(body.preferences).toMatchObject({ city: "Bangalore", budget: 2000, available_time: "4 hours" });
  expect(body.preferences.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  expect(body.preferences.timezone).toBeTruthy();
  expect(body.clarifications).toEqual([]);
});

test("a hand-typed form sends exactly what was typed", async ({ page, planApi }) => {
  planApi.reply([DAY_PLAN]);
  await fillRequired(page, { city: "Bangalore", time: "4 hours", budget: "1500" });
  await page.getByLabel("Interests").fill("food, books");
  await submitPlan(page);

  await expectPlan(page, DAY_PLAN.plan.headline);
  expect(planApi.bodies()[0].preferences).toMatchObject({
    city: "Bangalore",
    budget: 1500,
    available_time: "4 hours",
    interests: ["food", "books"],
  });
});

test("a clarifying question is answered and the answer is sent back", async ({ page, planApi }) => {
  planApi.reply([CLARIFY], [DAY_PLAN]);
  await fillRequired(page, { city: "Springfield", time: "3 hours", budget: "60" });
  await submitPlan(page);

  await page.getByLabel("Which Springfield do you mean?").fill("Springfield, Illinois");
  await page.getByRole("button", { name: "Answer and plan" }).click();

  await expectPlan(page, DAY_PLAN.plan.headline);
  expect(planApi.bodies()[1].clarifications).toEqual([
    { question: "Which Springfield do you mean?", answer: "Springfield, Illinois" },
  ]);
});

test.describe("after a plan", () => {
  test.beforeEach(async ({ page, planApi }) => {
    planApi.reply([DAY_PLAN], [CHEAPER_PLAN]);
    await fillRequired(page, { city: "Bangalore", time: "4 hours", budget: "2000" });
    await submitPlan(page);
    await expectPlan(page, DAY_PLAN.plan.headline);
  });

  test("a quick tweak replans and keeps the original request", async ({ page, planApi }) => {
    await page.getByRole("button", { name: "Cheaper" }).click();

    await expectPlan(page, CHEAPER_PLAN.plan.headline);
    const refined = planApi.bodies()[1];
    expect(refined.preferences.city).toBe("Bangalore");
    expect(refined.clarifications).toHaveLength(1);
    expect(refined.clarifications[0].answer).toContain("cheaper");
  });

  test("a typed change replans with those words", async ({ page, planApi }) => {
    await page.getByLabel("What to change").fill("start after lunch");
    await page.getByRole("button", { name: "Replan" }).click();

    await expectPlan(page, CHEAPER_PLAN.plan.headline);
    expect(planApi.bodies()[1].clarifications.at(-1)?.answer).toBe("start after lunch");
  });

  test("swapping one stop asks for a different place there", async ({ page, planApi }) => {
    const stop = page.getByRole("listitem").filter({ hasText: "Idli and filter coffee" });
    await stop.getByRole("button", { name: /Idli and filter coffee/ }).click();
    await stop.getByRole("button", { name: "Swap this stop" }).click();
    await stop.getByLabel("What didn't you like about this stop?").fill("too far");
    await stop.getByRole("button", { name: "Replace it" }).click();

    await expectPlan(page, CHEAPER_PLAN.plan.headline);
    const answer = planApi.bodies()[1].clarifications.at(-1)?.answer ?? "";
    expect(answer).toContain("Brahmin's Coffee Bar");
    expect(answer).toContain("too far");
  });

  test("the map shows a pin for every stop and asks the routing service once per route", async ({
    page,
    routingRequests,
  }) => {
    for (const place of Object.values(DAY_PLAN.places)) {
      await expect(page.getByTitle(place.name, { exact: true })).toBeVisible();
    }
    expect(routingRequests.some((path) => path.includes("routed-foot"))).toBe(true);
  });

  test("reporting wrong info on a place says thanks", async ({ page }) => {
    const stop = page.getByRole("listitem").filter({ hasText: "Shaded walk in Cubbon Park" });
    await stop.getByRole("button", { name: /Shaded walk in Cubbon Park/ }).click();
    await stop.getByRole("button", { name: "Report wrong info" }).click();
    await stop.getByRole("button", { name: "Was closed" }).click();
    await expect(stop.getByText("Thanks, noted")).toBeVisible();
  });
});

test("an evening plan renders after dark", async ({ page, planApi }) => {
  planApi.reply([NIGHT_PLAN]);
  await fillRequired(page, { city: "Bangalore", time: "3 hours", budget: "2000" });
  await page.getByLabel("Start around").fill("19:30");
  await submitPlan(page);

  await expectPlan(page, NIGHT_PLAN.plan.headline);
  await expect(page.getByRole("button", { name: /^19:30/ })).toBeVisible();
  expect(planApi.bodies()[0].preferences.start_time).toBe("19:30");
});
