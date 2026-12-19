import { ImageResponse } from "next/og";
import type { NextRequest } from "next/server";
import { money } from "@/lib/money";
import { dayLabel, decodeShare } from "@/lib/share";
import { clockMinutes } from "@/lib/time";

const SIZE = { width: 1200, height: 630 };
const MAX_STOPS = 4;

const cut = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

/** "10:00" as "10 AM", "13:30" as "1:30 PM": how people read times in a chat preview. */
function twelveHour(clock: string): string {
  const minutes = clockMinutes(clock);
  const hour = Math.floor(minutes / 60) % 24;
  const mins = minutes % 60;
  const suffix = hour < 12 ? "AM" : "PM";
  const h = hour % 12 === 0 ? 12 : hour % 12;
  return mins ? `${h}:${String(mins).padStart(2, "0")} ${suffix}` : `${h} ${suffix}`;
}

export function GET(request: NextRequest) {
  const shared = decodeShare(request.nextUrl.searchParams.get("d"));
  const headline = cut(shared?.plan.headline ?? "Plan a day out that fits how you feel", 70);
  const stops = shared?.plan.stops.slice(0, MAX_STOPS) ?? [];
  const day = dayLabel(shared?.date ?? shared?.weather?.date) ?? "A day out";
  const where = shared?.city ? `${day} in ${cut(shared.city, 30)}` : shared ? day : "Outplan";
  const cost = shared ? money(shared.check.total_cost, shared.country_code) : "";
  const group = shared ? (shared.people > 1 ? ` · ${shared.people} people · ${cost} each` : ` · ${cost}`) : "";

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 64,
          background: "linear-gradient(180deg, #a8d2ff 0%, #d9e6f2 50%, #fff0d8 100%)",
          color: "#1d1a33",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 30, color: "#3f3b5c" }}>{`${where}${group}`}</div>
          <div style={{ fontSize: 68, fontWeight: 700, lineHeight: 1.05, marginTop: 14, maxWidth: 1000 }}>{headline}</div>
        </div>
        <div style={{ display: "flex", gap: 18 }}>
          {stops.map((stop) => (
            <div
              key={`${stop.start}-${stop.title}`}
              style={{
                display: "flex",
                flexDirection: "column",
                flex: 1,
                padding: 22,
                borderRadius: 24,
                background: "rgba(255,255,255,0.6)",
              }}
            >
              <div style={{ fontSize: 34, fontWeight: 700 }}>{twelveHour(stop.start)}</div>
              <div style={{ fontSize: 24, marginTop: 6, color: "#3f3b5c" }}>
                {cut(stop.title, 48)}
              </div>
            </div>
          ))}
        </div>
      </div>
    ),
    { ...SIZE, headers: { "Cache-Control": "public, max-age=86400, immutable" } },
  );
}
