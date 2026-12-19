import { expect, type Page, type Request, test as base } from "@playwright/test";
import type { AgentEvent } from "@/lib/agent/events";
import { ROUTE_RESPONSE } from "./fixtures";

/** A 1x1 transparent PNG, served for every map tile so tests never reach a tile server. */
const BLANK_TILE = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64",
);

const TILE_HOSTS = ["server.arcgisonline.com", "tile.openstreetmap.org"];
const ROUTING_HOST = "routing.openstreetmap.de";

export type PlanReply = AgentEvent[] | { status: number; body: unknown } | "network-error";

export interface PlanApi {
  /** Queues the answers the planner gives, one per request, in order. The last one repeats. */
  reply(...replies: PlanReply[]): void;
  /** Bodies the page posted to /api/plan, oldest first. */
  requests: Request[];
  bodies(): PlanRequestBody[];
}

export interface PlanRequestBody {
  preferences: Record<string, unknown> & { city: string; date?: string; timezone?: string };
  clarifications: { question: string; answer: string }[];
}

interface Fixtures {
  planApi: PlanApi;
  routingRequests: string[];
  pageErrors: Error[];
}

/** Hosts the app may call that have no fake answer here; their requests are refused quietly. */
const QUIET_HOSTS = [/(^|\.)wikimedia\.org$/, /(^|\.)wikipedia\.org$/, /(^|\.)wikidata\.org$/];

const ndjson = (events: AgentEvent[]) => events.map((event) => JSON.stringify(event)).join("\n") + "\n";

/**
 * Every test runs offline: the planner API and the browser's calls to map, routing and photo
 * services are answered here, so tests cost nothing, never flake on a third party and never spend
 * the Gemini key. Requests to the app's own server go through untouched unless a test mocks them.
 */
export const test = base.extend<Fixtures>({
  pageErrors: [
    async ({ page }, provide) => {
      const errors: Error[] = [];
      page.on("pageerror", (error) => errors.push(error));
      await provide(errors);
      expect(errors, "the page threw an uncaught error").toEqual([]);
    },
    { auto: true },
  ],

  routingRequests: [
    async ({ context }, provide) => {
      const seen: string[] = [];
      const unexpected: string[] = [];
      await context.route(
        (url) => url.hostname !== "127.0.0.1" && url.hostname !== "localhost",
        async (route) => {
          const url = new URL(route.request().url());
          if (url.hostname === ROUTING_HOST) {
            seen.push(url.pathname);
            return route.fulfill({ json: ROUTE_RESPONSE, headers: { "access-control-allow-origin": "*" } });
          }
          if (TILE_HOSTS.includes(url.hostname)) return route.fulfill({ body: BLANK_TILE, contentType: "image/png" });
          if (!QUIET_HOSTS.some((host) => host.test(url.hostname))) unexpected.push(url.hostname);
          return route.abort("blockedbyclient");
        },
      );
      await provide(seen);
      expect(unexpected, "the page called an outside service the tests don't know about").toEqual([]);
    },
    { auto: true },
  ],

  planApi: async ({ page }, provide) => {
    const queue: PlanReply[] = [];
    const requests: Request[] = [];
    await page.route("**/api/plan", async (route) => {
      requests.push(route.request());
      const next = (queue.length > 1 ? queue.shift() : queue[0]) ?? { status: 500, body: { error: "No reply queued" } };
      if (next === "network-error") return route.abort("connectionreset");
      if (Array.isArray(next)) {
        return route.fulfill({ status: 200, contentType: "application/x-ndjson", body: ndjson(next) });
      }
      return route.fulfill({ status: next.status, json: next.body });
    });
    await provide({
      reply: (...replies) => queue.push(...replies),
      requests,
      bodies: () => requests.map((request) => request.postDataJSON() as PlanRequestBody),
    });
  },
});

export { expect };

/** Opens the planner and waits until React has hydrated, so the first click or key is never lost. */
export async function openPlanner(page: Page) {
  await page.goto("/");
  await expect(page.getByRole("group", { name: "Day", exact: true }).getByRole("button").first()).toBeVisible();
}

/** The planner's own error box. Next.js also renders a hidden role=alert route announcer outside <main>. */
export const planError = (page: Page) => page.getByRole("main").getByRole("alert");

/** Fills the required fields by their visible labels, the way a person would. */
export async function fillRequired(page: Page, values: { city: string; time: string; budget: string }) {
  await page.getByLabel("City").fill(values.city);
  await page.getByLabel("Time you have").fill(values.time);
  await page.getByLabel("Budget").fill(values.budget);
}

export async function submitPlan(page: Page) {
  await page.getByRole("button", { name: "Plan my day" }).click();
}

export async function expectPlan(page: Page, headline: string) {
  await expect(page.getByRole("heading", { name: headline })).toBeVisible();
}
