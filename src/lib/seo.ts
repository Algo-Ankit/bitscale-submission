import type { Metadata, MetadataRoute, Viewport } from "next";
import { OG_SIZE } from "./og/size";

const LIVE_SITE = "https://outplan.vercel.app";

export function siteUrl(override: string | undefined): URL {
  if (override && URL.canParse(override)) {
    const url = new URL(override);
    if (url.protocol === "https:") return new URL(url.origin);
  }
  return new URL(LIVE_SITE);
}

export const SITE_URL = siteUrl(process.env.NEXT_PUBLIC_SITE_URL);
export const SITE_NAME = "Outplan";
const TITLE = "Outplan: plan a day out around your mood";
const DESCRIPTION =
  "Tell Outplan your mood, budget and free hours. It plans your day out with real places, travel time and live weather. Free, no sign-up.";
export const SHARE_IMAGE_ALT = "Outplan, a day out planned around how you feel";

const PUBLIC_PAGES = ["/", "/privacy"] as const;

export const rootMetadata: Metadata = {
  metadataBase: SITE_URL,
  title: { default: TITLE, template: `%s · ${SITE_NAME}` },
  description: DESCRIPTION,
  applicationName: SITE_NAME,
  keywords: ["day planner", "weekend plans", "things to do today", "outing planner", "itinerary", "India"],
  category: "travel",
  formatDetection: { telephone: false, address: false, email: false },
  openGraph: { type: "website", siteName: SITE_NAME, locale: "en_IN", title: TITLE, description: DESCRIPTION },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION },
  verification: process.env.GOOGLE_SITE_VERIFICATION ? { google: process.env.GOOGLE_SITE_VERIFICATION } : undefined,
};

export const homeMetadata: Metadata = {
  alternates: { canonical: "/" },
  openGraph: { ...rootMetadata.openGraph, url: "/" },
};

interface PageInfo {
  path: string;
  title: string;
  description: string;
}

export function pageMetadata({ path, title, description }: PageInfo): Metadata {
  const fullTitle = `${title} · ${SITE_NAME}`;
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      ...rootMetadata.openGraph,
      url: path,
      title: fullTitle,
      description,
      images: [{ url: "/opengraph-image", ...OG_SIZE, alt: SHARE_IMAGE_ALT }],
    },
    twitter: {
      card: "summary_large_image",
      title: fullTitle,
      description,
      images: [{ url: "/twitter-image", ...OG_SIZE, alt: SHARE_IMAGE_ALT }],
    },
  };
}

export function shareImageUrl(encoded: string): string {
  return `/p/og?d=${encodeURIComponent(encoded.replace(/ /g, "+"))}`;
}

export const siteViewport: Viewport = {
  themeColor: "#F6EFE6",
  colorScheme: "light",
};

export function robotsRules(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: "/api/" }],
    sitemap: new URL("/sitemap.xml", SITE_URL).href,
  };
}

export function sitemapEntries(): MetadataRoute.Sitemap {
  return PUBLIC_PAGES.map((path) => ({
    url: new URL(path, SITE_URL).href,
    changeFrequency: "weekly",
    priority: path === "/" ? 1 : 0.3,
  }));
}

export function jsonLd(): string {
  const url = SITE_URL.href;
  const graph = {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "WebSite", "@id": `${url}#website`, name: SITE_NAME, url, inLanguage: "en-IN", description: DESCRIPTION },
      {
        "@type": "WebApplication",
        "@id": `${url}#app`,
        name: SITE_NAME,
        url,
        description: DESCRIPTION,
        applicationCategory: "TravelApplication",
        operatingSystem: "Web",
        inLanguage: "en-IN",
        isAccessibleForFree: true,
        offers: { "@type": "Offer", price: "0", priceCurrency: "INR" },
      },
    ],
  };
  return JSON.stringify(graph).replace(/</g, "\\u003c");
}
