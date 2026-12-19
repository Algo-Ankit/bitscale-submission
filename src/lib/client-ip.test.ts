import { describe, expect, it } from "vitest";
import { clientKey, trustsPlatformHeaders } from "./client-ip";

const headers = (entries: Record<string, string>) => new Headers(entries);

describe("clientKey", () => {
  it("trusts nothing when not running behind the platform proxy", () => {
    expect(clientKey(headers({ "x-forwarded-for": "203.0.113.9", "x-real-ip": "203.0.113.9" }), false)).toBe("untrusted");
  });

  it("prefers x-real-ip, which the platform always overwrites", () => {
    expect(clientKey(headers({ "x-real-ip": "203.0.113.5", "x-vercel-forwarded-for": "198.51.100.9" }), true)).toBe("203.0.113.5");
    expect(clientKey(headers({ "x-vercel-forwarded-for": "198.51.100.7", "x-forwarded-for": "203.0.113.9" }), true)).toBe("198.51.100.7");
  });

  it("falls back to x-real-ip, then the first x-forwarded-for entry", () => {
    expect(clientKey(headers({ "x-real-ip": "198.51.100.7" }), true)).toBe("198.51.100.7");
    expect(clientKey(headers({ "x-forwarded-for": "203.0.113.9, 10.0.0.1" }), true)).toBe("203.0.113.9");
  });

  it("ignores text that is not an IP address", () => {
    expect(clientKey(headers({ "x-vercel-forwarded-for": "not-an-ip", "x-real-ip": "<script>" }), true)).toBe("unknown");
    expect(clientKey(headers({ "x-forwarded-for": "1".repeat(500) }), true)).toBe("unknown");
  });

  it("groups an IPv6 address by its /64 so one home cannot rotate addresses", () => {
    expect(clientKey(headers({ "x-real-ip": "2001:db8:abcd:12:1::5" }), true)).toBe("2001:db8:abcd:12::/64");
    expect(clientKey(headers({ "x-real-ip": "2001:db8:abcd:12:ffff::9" }), true)).toBe("2001:db8:abcd:12::/64");
    expect(clientKey(headers({ "x-real-ip": "::1" }), true)).toBe("0:0:0:0::/64");
  });

  it("treats an IPv4-mapped IPv6 address as IPv4", () => {
    expect(clientKey(headers({ "x-real-ip": "::ffff:198.51.100.7" }), true)).toBe("198.51.100.7");
  });
});

describe("trustsPlatformHeaders", () => {
  it("trusts headers on Vercel even when only VERCEL_ENV is exposed", () => {
    expect(trustsPlatformHeaders({ VERCEL: "1" })).toBe(true);
    expect(trustsPlatformHeaders({ VERCEL_ENV: "preview" })).toBe(true);
    expect(trustsPlatformHeaders({})).toBe(false);
  });
});
