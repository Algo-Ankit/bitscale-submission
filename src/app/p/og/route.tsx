import { ImageResponse } from "next/og";
import type { NextRequest } from "next/server";
import { decodeShare } from "@/lib/share";

const SIZE = { width: 1200, height: 630 };
const MAX_STOPS = 4;

export function GET(request: NextRequest) {
  const shared = decodeShare(request.nextUrl.searchParams.get("d"));
  const headline = shared?.plan.headline ?? "Plan a Saturday that fits how you feel";
  const stops = shared?.plan.stops.slice(0, MAX_STOPS) ?? [];
  const where = shared?.city ? `Saturday in ${shared.city}` : "Saturday Planner";
  const group = shared && shared.people > 1 ? `, for ${shared.people}` : "";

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
              <div style={{ fontSize: 34, fontWeight: 700 }}>{stop.start}</div>
              <div style={{ fontSize: 24, marginTop: 6, color: "#3f3b5c" }}>
                {stop.title.length > 48 ? `${stop.title.slice(0, 47)}…` : stop.title}
              </div>
            </div>
          ))}
        </div>
      </div>
    ),
    SIZE,
  );
}
