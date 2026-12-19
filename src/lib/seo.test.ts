import { describe, expect, it } from "vitest";
import { homeMetadata, jsonLd, pageMetadata, shareImageUrl, robotsRules, rootMetadata, siteUrl, sitemapEntries, SITE_URL } from "./seo";

describe("siteUrl", () => {
  it("defaults to the live address", () => {
    expect(siteUrl(undefined).href).toBe("https://outplan.vercel.app/");
  });

  it("takes an https override such as a bought domain", () => {
    expect(siteUrl("https://outplan.app").href).toBe("https://outplan.app/");
  });

  it("ignores an override that is not https", () => {
    expect(siteUrl("http://outplan.app").href).toBe("https://outplan.vercel.app/");
    expect(siteUrl("javascript:alert(1)").href).toBe("https://outplan.vercel.app/");
    expect(siteUrl("nonsense").href).toBe("https://outplan.vercel.app/");
  });

  it("keeps only the origin of an override", () => {
    expect(siteUrl("https://outplan.app/some/path?x=1").href).toBe("https://outplan.app/");
  });
});

describe("rootMetadata", () => {
  it("builds every address from the live site", () => {
    expect(String(rootMetadata.metadataBase)).toBe(SITE_URL.href);
  });

  it("names pages as 'page · Outplan'", () => {
    expect(rootMetadata.title).toMatchObject({ template: "%s · Outplan" });
  });

  it("shows a large image when a link is shared", () => {
    expect(rootMetadata.twitter).toMatchObject({ card: "summary_large_image" });
    expect(rootMetadata.openGraph).toMatchObject({ siteName: "Outplan", type: "website", locale: "en_IN" });
  });

  it("does not point every page at the home page", () => {
    expect(rootMetadata.alternates?.canonical).toBeUndefined();
    expect(homeMetadata.alternates?.canonical).toBe("/");
  });

  it("keeps descriptions short enough for a search result", () => {
    expect(String(rootMetadata.description).length).toBeLessThanOrEqual(160);
  });
});

describe("robotsRules", () => {
  const rules = robotsRules();

  it("lets search engines in but keeps them out of the API", () => {
    expect(rules.rules).toEqual([{ userAgent: "*", allow: "/", disallow: "/api/" }]);
  });

  it("does not block shared plans, so chat apps can still show previews", () => {
    const blocked = [rules.rules].flat().flatMap((rule) => [rule.disallow ?? []].flat());
    expect(blocked.some((path) => path.startsWith("/p"))).toBe(false);
  });

  it("points to the sitemap on the live site", () => {
    expect(rules.sitemap).toBe("https://outplan.vercel.app/sitemap.xml");
  });
});

describe("sitemapEntries", () => {
  it("lists the public pages and no shared plans", () => {
    expect(sitemapEntries().map((entry) => entry.url)).toEqual([
      "https://outplan.vercel.app/",
      "https://outplan.vercel.app/privacy",
    ]);
  });
});

describe("jsonLd", () => {
  it("describes Outplan as a free web app", () => {
    const data = JSON.parse(jsonLd());
    const app = data["@graph"].find((node: { "@type": string }) => node["@type"] === "WebApplication");
    expect(app).toMatchObject({
      name: "Outplan",
      url: "https://outplan.vercel.app/",
      operatingSystem: "Web",
      offers: { "@type": "Offer", price: "0", priceCurrency: "INR" },
    });
  });

  it("cannot close the script tag it sits in", () => {
    expect(jsonLd()).not.toContain("<");
  });
});

describe("pageMetadata", () => {
  const privacy = pageMetadata({ path: "/privacy", title: "Privacy", description: "What we keep." });

  it("gives a page its own address and preview text", () => {
    expect(privacy.alternates?.canonical).toBe("/privacy");
    expect(privacy.openGraph).toMatchObject({ url: "/privacy", title: "Privacy · Outplan", description: "What we keep.", siteName: "Outplan" });
    expect(privacy.twitter).toMatchObject({ card: "summary_large_image", title: "Privacy · Outplan", description: "What we keep." });
  });

  it("keeps the share picture, which a page's own preview text would otherwise drop", () => {
    expect(privacy.openGraph).toMatchObject({ images: [{ url: "/opengraph-image", width: 1200, height: 630 }] });
    expect(privacy.twitter).toMatchObject({ images: [{ url: "/twitter-image", width: 1200, height: 630 }] });
  });

  it("keeps the home page's full title", () => {
    expect(homeMetadata.openGraph).toMatchObject({ url: "/", title: rootMetadata.openGraph?.title });
  });
});

describe("shareImageUrl", () => {
  it("survives the + signs a copied link turns into spaces", () => {
    const url = new URL(shareImageUrl("ab+c d$"), "https://outplan.vercel.app");
    expect(url.pathname).toBe("/p/og");
    expect(url.searchParams.get("d")).toBe("ab+c+d$");
  });
});
