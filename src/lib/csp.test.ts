import { describe, expect, it } from "vitest";
import nextConfig from "../../next.config";
import { contentSecurityPolicy } from "./csp";

const directive = (policy: string, name: string) => policy.split("; ").find((part) => part.startsWith(`${name} `)) ?? "";

describe("BUG-15: Content-Security-Policy", () => {
  const policy = contentSecurityPolicy(true);

  it("allows scripts only from Outplan itself and blocks plugins, framing and other form targets", () => {
    expect(directive(policy, "script-src")).not.toMatch(/'unsafe-eval'|https:(?!\/\/va\.vercel-scripts\.com)/);
    expect(directive(policy, "object-src")).toBe("object-src 'none'");
    expect(directive(policy, "frame-ancestors")).toBe("frame-ancestors 'none'");
    expect(directive(policy, "form-action")).toBe("form-action 'self'");
    expect(directive(policy, "base-uri")).toBe("base-uri 'self'");
  });

  it("lets the browser reach the routing and photo services the map uses, and nothing else", () => {
    const connect = directive(policy, "connect-src");
    for (const host of ["https://routing.openstreetmap.de", "https://commons.wikimedia.org", "https://www.wikidata.org", "https://*.wikipedia.org"]) {
      expect(connect).toContain(host);
    }
    expect(connect).not.toContain("nominatim");
    expect(connect).not.toContain("googleapis");
  });

  it("allows map tiles and place photos", () => {
    expect(directive(policy, "img-src")).toContain("https:");
  });

  it("lets the dev server run, but only outside production", () => {
    expect(directive(contentSecurityPolicy(false), "script-src")).toContain("'unsafe-eval'");
  });

  it("is sent on every page", async () => {
    const rules = (await nextConfig.headers?.()) ?? [];
    const all = rules.find((rule) => rule.source === "/:path*");
    expect(all?.headers.some((header) => header.key === "Content-Security-Policy")).toBe(true);
  });
});
