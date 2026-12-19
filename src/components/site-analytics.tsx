"use client";

import { Analytics } from "@vercel/analytics/next";
import { withoutQuery } from "@/lib/analytics";

export function SiteAnalytics() {
  return <Analytics beforeSend={withoutQuery} />;
}
