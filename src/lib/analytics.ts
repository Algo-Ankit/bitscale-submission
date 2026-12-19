import type { BeforeSendEvent } from "@vercel/analytics/next";

export function withoutQuery<T extends BeforeSendEvent>(event: T): T | null {
  if (!URL.canParse(event.url)) return null;
  const url = new URL(event.url);
  url.search = "";
  url.hash = "";
  return { ...event, url: url.href };
}
