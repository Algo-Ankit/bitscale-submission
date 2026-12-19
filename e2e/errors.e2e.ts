import { DAY_PLAN, TRACE } from "./fixtures";
import { expect, expectPlan, fillRequired, openPlanner, planError, submitPlan, test } from "./support";

test.beforeEach(async ({ page }) => {
  await openPlanner(page);
  await fillRequired(page, { city: "Bangalore", time: "4 hours", budget: "2000" });
});

test("a server error shows its message in place and the form works again", async ({ page, planApi }) => {
  planApi.reply({ status: 503, body: { error: "The planner is busy right now. Try again in a minute." } }, [DAY_PLAN]);
  await submitPlan(page);

  await expect(planError(page)).toHaveText(/The planner is busy right now/);
  await submitPlan(page);
  await expectPlan(page, DAY_PLAN.plan.headline);
  await expect(planError(page)).toHaveCount(0);
});

test("too many requests says to wait", async ({ page, planApi }) => {
  planApi.reply({ status: 429, body: {} });
  await submitPlan(page);
  await expect(planError(page)).toHaveText(/Wait a minute/);
});

test("an error with no message still says what happened", async ({ page, planApi }) => {
  planApi.reply({ status: 504, body: {} });
  await submitPlan(page);
  await expect(planError(page)).toHaveText(/timed out/);
});

test("an error inside the stream is shown", async ({ page, planApi }) => {
  planApi.reply([{ type: "error", message: "Couldn't find that city." }]);
  await submitPlan(page);
  await expect(planError(page)).toHaveText(/Couldn't find that city/);
});

test("a dropped connection is reported, not shown as a finished plan", async ({ page, planApi }) => {
  planApi.reply("network-error");
  await submitPlan(page);
  await expect(planError(page)).toHaveText(/Lost the connection/);
  await expect(page.getByRole("button", { name: "Plan my day" })).toBeEnabled();
});

test("the real server rejects a bad request with a readable reason", async ({ page }) => {
  await page.getByLabel("Time you have").fill("whenever");
  await submitPlan(page);
  await expect(planError(page)).toHaveText(/Say how long you're free/);
});

test("a stream that ends without a plan says so, and Try again replans", async ({ page, planApi }) => {
  planApi.reply([...TRACE], [DAY_PLAN]);
  await submitPlan(page);
  await expect(planError(page)).toBeVisible();

  await planError(page).getByRole("button", { name: "Try again" }).click();
  await expectPlan(page, DAY_PLAN.plan.headline);
  expect(planApi.bodies()[1]).toEqual(planApi.bodies()[0]);
});
