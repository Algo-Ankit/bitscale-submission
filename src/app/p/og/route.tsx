import { ImageResponse } from "next/og";
import type { NextRequest } from "next/server";
import { clientKey, trustsPlatformHeaders } from "@/lib/client-ip";
import { checkImageQuota, imageLimitsFromEnv } from "@/lib/image-quota";
import { money } from "@/lib/money";
import { ShareCard, ogFonts } from "@/lib/og/card";
import { OG_SIZE } from "@/lib/og/size";
import { dayLabel, decodeShare } from "@/lib/share";
import { rateKeySecret, rateStoreFromEnv } from "@/lib/plan-quota";
import { clockMinutes } from "@/lib/time";

const MAX_STOPS = 4;
const store = rateStoreFromEnv(process.env);
const limits = imageLimitsFromEnv(process.env);

/** "10:00" as "10 AM", "13:30" as "1:30 PM": how people read times in a chat preview. */
function twelveHour(clock: string): string {
  const minutes = clockMinutes(clock);
  const hour = Math.floor(minutes / 60) % 24;
  const mins = minutes % 60;
  const suffix = hour < 12 ? "AM" : "PM";
  const h = hour % 12 === 0 ? 12 : hour % 12;
  return mins ? `${h}:${String(mins).padStart(2, "0")} ${suffix}` : `${h} ${suffix}`;
}

export async function GET(request: NextRequest) {
  const client = clientKey(request.headers, trustsPlatformHeaders(process.env));
  const quota = await checkImageQuota(store, client, Date.now(), limits, rateKeySecret(process.env));
  if (!quota.ok) {
    return new Response("Too many preview images. Try again in a minute.", {
      status: 429,
      headers: { "Retry-After": String(quota.retryAfterSeconds), "Cache-Control": "no-store" },
    });
  }
  const shared = decodeShare(request.nextUrl.searchParams.get("d"));
  const headline = shared?.plan.headline ?? "Plan a day out that fits how you feel.";
  const day = dayLabel(shared?.date ?? shared?.weather?.date) ?? "A day out";
  const where = shared?.city ? `${day} in ${shared.city}` : shared ? day : "Free day plans, made for India";
  const cost = shared ? money(shared.check.total_cost, shared.country_code) : "";
  const group = shared ? (shared.people > 1 ? ` · ${shared.people} people · ${cost} each` : ` · ${cost}`) : "";
  const stops = (shared?.plan.stops.slice(0, MAX_STOPS) ?? []).map((stop) => ({
    time: twelveHour(stop.start),
    label: stop.title,
  }));

  return new ImageResponse(<ShareCard eyebrow={`${where}${group}`} headline={headline} stops={stops} />, {
    ...OG_SIZE,
    fonts: await ogFonts(),
    headers: { "Cache-Control": "public, max-age=86400, immutable" },
  });
}
