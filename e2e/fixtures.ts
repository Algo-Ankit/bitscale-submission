import type { AgentEvent } from "@/lib/agent/events";

export type PlanEvent = Extract<AgentEvent, { type: "plan" }>;

const PLAN_DATE = "2026-12-26";

const hours = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => ({
    time: `${String(from + i).padStart(2, "0")}:00`,
    conditions: "clear",
    temp_c: 24,
    rain_chance_pct: 5,
  }));

const weather = {
  date: PLAN_DATE,
  conditions: "clear",
  high_c: 28,
  low_c: 17,
  rain_chance_pct: 5,
  sunrise: "06:35",
  sunset: "18:05",
  hours: hours(6, 23),
};

const places: PlanEvent["places"] = {
  "osm-n1": {
    id: "osm-n1",
    name: "Cubbon Park",
    category: "park",
    lat: 12.9763,
    lon: 77.5929,
    distance_km: 1.2,
    address: "Kasturba Road",
    details: { opening_hours: "Mo-Su 06:00-18:00" },
  },
  "osm-n2": {
    id: "osm-n2",
    name: "Brahmin's Coffee Bar",
    category: "cafe",
    lat: 12.9539,
    lon: 77.5684,
    distance_km: 3.1,
    details: { "diet:vegetarian": "only", cuisine: "south_indian" },
  },
  "osm-n3": {
    id: "osm-n3",
    name: "Blossom Book House",
    category: "books",
    lat: 12.9757,
    lon: 77.6055,
    distance_km: 1.8,
    details: {},
  },
};

function planEvent(headline: string, starts: [string, string][], totalCost: number): PlanEvent {
  const ids = Object.keys(places);
  return {
    type: "plan",
    plan: {
      headline,
      summary: "A slow, green start, then filter coffee and a quiet browse. Easy on tired legs.",
      stops: starts.map(([start, end], i) => ({
        place_id: ids[i],
        title: ["Shaded walk in Cubbon Park", "Idli and filter coffee", "Browse second-hand books"][i],
        start,
        end,
        estimated_cost: [0, 150, 400][i],
        cost_breakdown: [[], [{ item: "Idli vada", amount: 80 }, { item: "Filter coffee", amount: 70 }], [{ item: "Two paperbacks", amount: 400 }]][i],
        must_try: i === 1 ? ["Idli vada"] : [],
        famous_for: i === 1 ? "Soft idlis and strong coffee" : undefined,
        why: "Fits a tired but curious mood without long queues.",
      })),
      travel_cost: 120,
      travel_breakdown: "Two short auto rides",
      budget_note: "Estimated from typical local prices.",
      tradeoffs: ["Skipped live music to keep the day calm"],
      backup_plan: "If it rains, stay longer at the bookshop.",
    },
    check: { total_cost: totalCost, total_minutes: 240, passed: true, issues: [] },
    places,
    date: PLAN_DATE,
    weather,
    country_code: "in",
  };
}

export const DAY_PLAN = planEvent(
  "Slow greens and filter coffee",
  [
    ["10:00", "11:00"],
    ["11:20", "12:20"],
    ["12:40", "13:40"],
  ],
  670,
);

export const CHEAPER_PLAN = planEvent(
  "Greens and coffee on a shoestring",
  [
    ["10:00", "11:00"],
    ["11:20", "12:20"],
    ["12:40", "13:40"],
  ],
  400,
);

export const NIGHT_PLAN = planEvent(
  "Late coffee and bookshop lights",
  [
    ["19:30", "20:30"],
    ["20:45", "21:45"],
    ["22:00", "22:45"],
  ],
  670,
);

export const TRACE: AgentEvent[] = [
  { type: "thought", text: "Looking for calm places near the centre." },
  { type: "tool_call", name: "search_places", args: { query: "park" } },
  { type: "tool_result", name: "search_places", ok: true, summary: "Found 3 places" },
];

export const CLARIFY: AgentEvent = { type: "clarify", questions: ["Which Springfield do you mean?"] };

export const ROUTE_RESPONSE = {
  routes: [
    {
      geometry: {
        coordinates: [
          [77.5929, 12.9763],
          [77.58, 12.965],
          [77.5684, 12.9539],
          [77.59, 12.965],
          [77.6055, 12.9757],
        ],
      },
      legs: [
        { distance: 3100, duration: 2200 },
        { distance: 3900, duration: 2800 },
      ],
    },
  ],
};
