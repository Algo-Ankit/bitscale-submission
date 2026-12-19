import { DAY_PLAN, NIGHT_PLAN } from "./fixtures";
import { expect, expectPlan, fillRequired, openPlanner, submitPlan, test } from "./support";

async function planAndGetShareLink(page: import("@playwright/test").Page): Promise<string> {
  await openPlanner(page);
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
    await expect(page.getByRole("button", { name: stop.title })).toBeVisible();
  }
  await page.getByRole("button", { name: DAY_PLAN.plan.stops[1].title }).click();
  await expect(page.getByText("Soft idlis and strong coffee")).toBeVisible();
  await expect(page.getByRole("button", { name: "Swap this stop" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Plan your own" })).toBeVisible();
});

test("a shared night plan is dark from the first paint, before the page's scripts load", async ({ page, planApi }) => {
  planApi.reply([NIGHT_PLAN]);
  await openPlanner(page);
  await fillRequired(page, { city: "Bangalore", time: "3 hours", budget: "2000" });
  await submitPlan(page);
  await expectPlan(page, NIGHT_PLAN.plan.headline);
  const text = new URL((await page.getByRole("link", { name: "Send on WhatsApp" }).getAttribute("href")) ?? "").searchParams.get("text") ?? "";
  const link = new URL(text.match(/https?:\/\/\S+\/p\?d=\S+/)![0]);
  expect(link.searchParams.get("n")).toBe("1");

  // With the app's scripts blocked, only the tiny inline script in the page shell can set the theme.
  await page.route("**/_next/static/**/*.js", (route) => route.abort());
  await page.goto(link.pathname + link.search);
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(15, 16, 20)");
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

test("on a phone, Copy link opens the share sheet with the plan link", async ({ page, planApi, isMobile }) => {
  test.skip(!isMobile, "desktops use the clipboard");
  await page.addInitScript(() => {
    const shared: ShareData[] = [];
    Object.assign(window, { __shared: shared });
    navigator.share = async (data?: ShareData) => {
      if (data) shared.push(data);
    };
  });
  planApi.reply([DAY_PLAN]);
  const link = await planAndGetShareLink(page);

  await page.getByRole("button", { name: "Copy link" }).click();
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { __shared: ShareData[] }).__shared[0]?.url))
    .toBe(link);
});

test("a broken link explains itself instead of crashing", async ({ page }) => {
  await page.goto("/p?d=not-a-real-plan");
  await expect(page.getByRole("heading", { name: "This plan link is incomplete" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Plan your day" })).toBeVisible();
});

test("BUG-15: every page is served with a Content-Security-Policy", async ({ page }) => {
  const response = await page.goto("/");
  const policy = response?.headers()["content-security-policy"] ?? "";
  expect(policy).toContain("default-src 'self'");
  expect(policy).toContain("object-src 'none'");
});
