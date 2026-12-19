import { describe, expect, it } from "vitest";
import { withoutQuery } from "./analytics";

describe("withoutQuery", () => {
  it("drops the plan carried in a share link before a visit is counted", () => {
    const event = { type: "pageview" as const, url: "https://outplan.vercel.app/p?d=N4IgLgFg9gzgZBGBXA#top" };
    expect(withoutQuery(event)).toEqual({ type: "pageview", url: "https://outplan.vercel.app/p" });
  });

  it("keeps a plain page address as it is", () => {
    const event = { type: "pageview" as const, url: "https://outplan.vercel.app/privacy" };
    expect(withoutQuery(event)).toEqual(event);
  });

  it("skips the visit when the address cannot be read", () => {
    expect(withoutQuery({ type: "pageview", url: "not a url" })).toBeNull();
  });
});
