import { DAY_PLAN } from "./fixtures";
import { expect, expectPlan, fillRequired, submitPlan, test } from "./support";

async function planAndGetShareLink(page: import("@playwright/test").Page): Promise<string> {
  await page.goto("/");
  await fillRequired(page, { city: "Bangalore", time: "4 hours", budget: "2000" });
  await submitPlan(page);
  await expectPlan(page, DAY_PLAN.plan.headline);
  const href = await page.getByRole("link", { name: "Send on WhatsApp" }).getAttribute("href");
  const text = new URL(href ?? "").searchParams.get("text") ?? "";
  const link = text.match(/https?:\/\/\S+\/p\?d=\S+/)?.[0];
  expect(link, "the WhatsApp message carries the plan link").toBeTruthy();
  return link!;
}

test("a shared link opens the same plan read-only", async ({ page, planApi }) => {
  planApi.reply([DAY_PLAN]);
  const link = await planAndGetShareLink(page);

  await page.goto(link);
  await expectPlan(page, DAY_PLAN.plan.headline);
  await expect(page.getByText(/shared with you/)).toBeVisible();
  for (const stop of DAY_PLAN.plan.stops) {
    await expect(page.getByRole("button", { name: new RegExp(stop.title) })).toBeVisible();
  }
  await expect(page.getByRole("button", { name: "Swap this stop" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Plan your own" })).toBeVisible();
});

test("copy link puts the plan link on the clipboard", async ({ page, planApi, context, isMobile }) => {
  test.skip(isMobile, "phones use the system share sheet instead of the clipboard");
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  planApi.reply([DAY_PLAN]);
  const link = await planAndGetShareLink(page);

  await page.getByRole("button", { name: "Copy link" }).click();
  await expect(page.getByRole("button", { name: "Link copied" })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(link);
});

test("a broken link explains itself instead of crashing", async ({ page }) => {
  await page.goto("/p?d=not-a-real-plan");
  await expect(page.getByRole("heading", { name: "This plan link is incomplete" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Plan your day" })).toBeVisible();
});
