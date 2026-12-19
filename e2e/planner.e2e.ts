import { CHEAPER_PLAN, CLARIFY, DAY_PLAN, NIGHT_PLAN, TRACE } from "./fixtures";
import { displayTime } from "@/lib/display-time";
import { expect, expectPlan, fillRequired, openPlanner, stopCard, submitPlan, test } from "./support";

test.beforeEach(async ({ page }) => {
  await openPlanner(page);
});

test("an example fills the form and plans a day from the stream", async ({ page, planApi }) => {
  planApi.reply([...TRACE, DAY_PLAN]);
  await page.getByRole("button", { name: "Tired foodie in Bangalore" }).click();
  await expect(page.getByLabel("City")).toHaveValue("Bangalore");
  await submitPlan(page);

  await expectPlan(page, DAY_PLAN.plan.headline);
  for (const stop of DAY_PLAN.plan.stops) {
    await expect(page.getByRole("button", { name: stop.title })).toBeVisible();
  }
  const [body] = planApi.bodies();
  expect(body.preferences).toMatchObject({ city: "Bangalore", budget: 2000, available_time: "4 hours" });
  expect(body.clarifications).toEqual([]);
  await expect(page.getByText("Found 3 places")).toBeAttached();
  await expect(page.getByRole("main").getByText(/670/).filter({ visible: true }).first()).toBeVisible();

  const coffee = stopCard(page, "Idli and filter coffee");
  await coffee.getByRole("button", { name: "Idli and filter coffee" }).click();
  const costs = coffee.getByRole("list", { name: "Itemized cost estimate" });
  await expect(costs).toContainText("Filter coffee");
  await expect(costs).toContainText("70");
});

test("the picked day and the browser's time zone are sent", async ({ page, planApi }) => {
  await page.clock.setFixedTime(new Date("2026-12-24T10:00:00+05:30"));
  await openPlanner(page);
  planApi.reply([DAY_PLAN]);
  await fillRequired(page, { city: "Bangalore", time: "4 hours", budget: "2000" });
  await page.getByRole("group", { name: "Day", exact: true }).getByRole("button", { name: "Tomorrow" }).click();
  await submitPlan(page);

  await expectPlan(page, DAY_PLAN.plan.headline);
  const { date, timezone } = planApi.bodies()[0].preferences;
  expect(date).toBe("2026-12-25");
  expect(["Asia/Kolkata", "Asia/Calcutta"], "Chromium may report the older name for India's zone").toContain(timezone);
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
    expect(refined.clarifications).toEqual([
      { question: "How should the plan change?", answer: "Make it cheaper: the last plan cost 670; aim for about 402." },
    ]);
  });

  test("a typed change replans with those words", async ({ page, planApi }) => {
    await page.getByLabel("What to change").fill("start after lunch");
    await page.getByRole("button", { name: "Replan" }).click();

    await expectPlan(page, CHEAPER_PLAN.plan.headline);
    expect(planApi.bodies()[1].clarifications.at(-1)?.answer).toBe("start after lunch");
  });

  test("swapping one stop asks for a different place there", async ({ page, planApi }) => {
    const stop = stopCard(page, "Idli and filter coffee");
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
    await expect.poll(() => routingRequests.filter((path) => path.includes("routed-foot")).length).toBe(1);
    await expect.poll(() => routingRequests.filter((path) => path.includes("routed-car")).length).toBe(1);
  });

  test("reporting wrong info on a place says thanks", async ({ page }) => {
    await page.route("**/api/report", (route) => route.fulfill({ status: 204 }));
    const stop = stopCard(page, "Shaded walk in Cubbon Park");
    await stop.getByRole("button", { name: /Shaded walk in Cubbon Park/ }).click();
    await stop.getByRole("button", { name: "Report wrong info" }).click();
    const sent = page.waitForRequest((request) => request.url().endsWith("/api/report") && request.method() === "POST");
    await stop.getByRole("button", { name: "Was closed" }).click();
    expect((await sent).postDataJSON()).toEqual({ place_id: "osm-n1", reason: "closed" });
    await expect(stop.getByText("Thanks, noted")).toBeVisible();
  });

  test("a report that can't be sent says so instead of thanks", async ({ page }) => {
    await page.route("**/api/report", (route) => route.fulfill({ status: 503, body: "{}" }));
    const stop = stopCard(page, "Shaded walk in Cubbon Park");
    await stop.getByRole("button", { name: /Shaded walk in Cubbon Park/ }).click();
    await stop.getByRole("button", { name: "Report wrong info" }).click();
    await stop.getByRole("button", { name: "Was closed" }).click();
    await expect(stop.getByText("Couldn't send that. Try again.")).toBeVisible();
    await expect(stop.getByText("Thanks, noted")).toHaveCount(0);
  });
});

test("an evening plan keeps its evening times", async ({ page, planApi }) => {
  planApi.reply([NIGHT_PLAN]);
  await fillRequired(page, { city: "Bangalore", time: "3 hours", budget: "2000" });
  await page.getByLabel("Start around").fill("19:30");
  await submitPlan(page);

  await expectPlan(page, NIGHT_PLAN.plan.headline);
  for (const stop of NIGHT_PLAN.plan.stops) {
    // Times read the way India reads them ("7:30 PM"), and stay in the evening.
    await expect(stopCard(page, stop.title).getByText(new RegExp(`^${displayTime(stop.start, "in")} ·`))).toBeVisible();
  }
  expect(planApi.bodies()[0].preferences.start_time).toBe("19:30");
});

test("a plan that happens after dark turns the page to night, and a day plan turns it back", async ({ page, planApi }) => {
  planApi.reply([NIGHT_PLAN], [DAY_PLAN]);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await fillRequired(page, { city: "Bangalore", time: "3 hours", budget: "2000" });
  await submitPlan(page);
  await expectPlan(page, NIGHT_PLAN.plan.headline);
  await expect(page.locator("[data-night]")).toHaveCount(1);
  await expect(page.locator("body")).toHaveCSS("color", "rgb(243, 236, 227)");
  // Both strokes of the route draw themselves in, in either theme.
  await expect(page.locator(".route-line")).toHaveCSS("animation-name", "route-draw");
  await expect(page.locator(".route-casing")).toHaveCSS("animation-name", "route-draw");

  await page.getByRole("button", { name: "Different places" }).click();
  await expectPlan(page, DAY_PLAN.plan.headline);
  await expect(page.locator("[data-night]")).toHaveCount(0);
  await expect(page.locator("body")).toHaveCSS("color", "rgb(31, 26, 23)");
});

test("on a wide screen a finished plan folds the form into a short card that opens it again", async ({
  page,
  planApi,
  isMobile,
}) => {
  test.skip(isMobile, "the form only folds on wide screens");
  planApi.reply([DAY_PLAN]);
  await fillRequired(page, { city: "Bangalore", time: "4 hours", budget: "2000" });
  await submitPlan(page);
  await expectPlan(page, DAY_PLAN.plan.headline);

  const card = page.getByRole("region", { name: "Your request" });
  await expect(card).toContainText("4 hours");
  await expect(card).toContainText("₹2,000 per person");
  await expect(page.getByLabel("City")).toBeHidden();

  const map = page.getByRole("region", { name: "Map" });
  await card.getByRole("button", { name: "Change details" }).press("Enter");
  await expect(page.getByLabel("City")).toHaveValue("Bangalore");
  await expect(page.getByLabel("City")).toBeFocused();

  // The plan column narrows; the map reframes so every pin stays inside it.
  await expect(async () => {
    const box = await map.locator(".leaflet-container").boundingBox();
    for (const pin of await map.locator(".map-pin").all()) {
      const spot = await pin.boundingBox();
      expect(spot!.x).toBeGreaterThanOrEqual(box!.x);
      expect(spot!.x + spot!.width).toBeLessThanOrEqual(box!.x + box!.width);
    }
  }).toPass();
});

test("on a wide screen, a map the reader zoomed keeps its zoom when the form opens again", async ({
  page,
  planApi,
  isMobile,
}) => {
  test.skip(isMobile, "the form only folds on wide screens");
  planApi.reply([DAY_PLAN]);
  await fillRequired(page, { city: "Bangalore", time: "4 hours", budget: "2000" });
  await submitPlan(page);
  await expectPlan(page, DAY_PLAN.plan.headline);

  const map = page.getByRole("region", { name: "Map" });
  const pins = map.locator(".map-pin");
  await expect(pins).toHaveCount(DAY_PLAN.plan.stops.length);
  const gap = async () => {
    const [a, b] = await Promise.all([pins.nth(0).boundingBox(), pins.nth(1).boundingBox()]);
    return Math.hypot(a!.x - b!.x, a!.y - b!.y);
  };
  const before = await gap();
  await map.getByRole("button", { name: "Zoom in" }).click();
  await expect.poll(gap).toBeGreaterThan(before * 1.5);
  const zoomed = await gap();

  await page.getByRole("region", { name: "Your request" }).getByRole("button", { name: "Change details" }).click();
  await expect(page.getByLabel("City")).toBeVisible();
  await expect.poll(async () => Math.abs((await gap()) - zoomed)).toBeLessThan(2);
});

test("on a wide screen, the map reframes on every width change until the reader moves it", async ({
  page,
  planApi,
  isMobile,
}) => {
  test.skip(isMobile, "the form only folds on wide screens");
  planApi.reply([DAY_PLAN]);
  await fillRequired(page, { city: "Bangalore", time: "4 hours", budget: "2000" });
  await submitPlan(page);
  await expectPlan(page, DAY_PLAN.plan.headline);
  const map = page.getByRole("region", { name: "Map" });
  const pinsInside = async () => {
    const box = (await map.locator(".leaflet-container").boundingBox())!;
    for (const pin of await map.locator(".map-pin").all()) {
      const spot = (await pin.boundingBox())!;
      expect(spot.x).toBeGreaterThanOrEqual(box.x);
      expect(spot.x + spot.width).toBeLessThanOrEqual(box.x + box.width);
    }
  };
  await page.getByRole("region", { name: "Your request" }).getByRole("button", { name: "Change details" }).click();
  await expect(pinsInside).toPass();
  await page.setViewportSize({ width: 1024, height: 800 });
  await expect(pinsInside).toPass();
});

test("on a wide screen, the form folds after a plan that needed a question first", async ({ page, planApi, isMobile }) => {
  test.skip(isMobile, "the form only folds on wide screens");
  planApi.reply([CLARIFY], [DAY_PLAN]);
  await fillRequired(page, { city: "Springfield", time: "3 hours", budget: "60" });
  await submitPlan(page);
  await page.getByLabel("Which Springfield do you mean?").fill("Springfield, Illinois");
  await page.getByRole("button", { name: "Answer and plan" }).click();

  await expectPlan(page, DAY_PLAN.plan.headline);
  await expect(page.getByRole("region", { name: "Your request" })).toBeVisible();
  await expect(page.getByLabel("City")).toBeHidden();
});
