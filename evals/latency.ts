import type { AgentEvent } from "../src/lib/agent/events";
import type { LlmClient, LlmReply, ToolCall, ToolResult } from "../src/lib/agent/llm";
import { type AgentDeps, runAgent } from "../src/lib/agent/run-agent";
import type { PlanRequest } from "../src/lib/domain";

const LATENCY_MS = { nominatim: 700, photon: 400, weather: 350, aiTool: 1500, aiPlan: 5000 };
const CITY = { lat: 12.9768, lon: 77.5901 };
const ANCHOR = { lat: 12.9763, lon: 77.5929 };
const QUERIES = ["park", "restaurant", "live music"];

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

interface Counts {
  nominatim: number;
  photon: number;
  weather: number;
  aiTurns: number;
}

function fakeServices(counts: Counts): typeof fetch {
  return (async (input: string | URL | Request) => {
    const url = String(input);
    if (url.includes("open-meteo")) {
      counts.weather++;
      await sleep(LATENCY_MS.weather);
      return Response.json(forecast());
    }
    if (url.includes("photon.komoot.io")) {
      counts.photon++;
      await sleep(LATENCY_MS.photon);
      return Response.json({ features: [] });
    }
    counts.nominatim++;
    await sleep(LATENCY_MS.nominatim);
    if (url.includes("featureType=settlement")) {
      return Response.json([{ name: "Bengaluru", display_name: "Bengaluru, Karnataka, India", addresstype: "city", lat: "12.9768", lon: "77.5901" }]);
    }
    if (url.includes("limit=1")) return Response.json([{ display_name: "Indiranagar, Bengaluru, Karnataka", lat: "12.9719", lon: "77.6412" }]);
    const q = new URL(url).searchParams.get("q") ?? "place";
    return Response.json(
      Array.from({ length: 5 }, (_, i) => ({
        osm_type: "node",
        osm_id: q.length * 100 + i,
        name: `${q} spot ${i + 1}`,
        category: "amenity",
        type: "cafe",
        lat: String(ANCHOR.lat + i / 1000),
        lon: String(ANCHOR.lon + i / 1000),
        extratags: { opening_hours: "Mo-Su 08:00-22:00" },
      })),
    );
  }) as typeof fetch;
}

function forecast() {
  const time = Array.from({ length: 24 }, (_, h) => `2026-12-26T${String(h).padStart(2, "0")}:00`);
  return {
    daily: {
      weather_code: [0],
      temperature_2m_max: [28],
      temperature_2m_min: [16],
      precipitation_probability_max: [5],
      sunrise: ["2026-12-26T06:40"],
      sunset: ["2026-12-26T18:00"],
    },
    hourly: { time, temperature_2m: time.map(() => 22), precipitation_probability: time.map(() => 5), weather_code: time.map(() => 0) },
  };
}

/** A model that follows the system prompt's workflow, skipping any lookup the request already answers. */
function promptFollowingModel(counts: Counts): LlmClient {
  return {
    startSession() {
      let stage = "start";
      let weatherKnown = false;
      return {
        async send(input: string | ToolResult[]): Promise<LlmReply> {
          counts.aiTurns++;
          const first = typeof input === "string" ? input : "";
          const cityKnown = first.includes("Already looked up:") && first.includes("find_city");
          if (stage === "start") weatherKnown = first.includes("Already looked up:") && first.includes("get_weather");
          let calls: ToolCall[];
          if (stage === "start" && !cityKnown) {
            stage = "city";
            calls = [{ name: "find_city", args: { city: "Bangalore" } }];
          } else if (stage === "start" || stage === "city") {
            stage = "anchor";
            calls = [
              ...(weatherKnown ? [] : [{ name: "get_weather", args: CITY }]),
              { name: "search_places", args: { query: "cafe", ...CITY } },
            ];
          } else if (stage === "anchor") {
            stage = "cluster";
            calls = QUERIES.map((query) => ({ name: "search_places", args: { query, ...ANCHOR, radius_km: 1.5 } }));
          } else if (stage === "cluster") {
            stage = "rank";
            calls = [{ name: "rank_neighborhoods", args: {} }];
          } else {
            await sleep(LATENCY_MS.aiPlan);
            return { thoughts: [], toolCalls: [{ name: "submit_plan", args: {} }] };
          }
          await sleep(LATENCY_MS.aiTool);
          return { thoughts: [], toolCalls: calls };
        },
      };
    },
  };
}

const request: PlanRequest = {
  preferences: {
    city: "Bangalore",
    area: "Indiranagar",
    budget: 2000,
    people: 1,
    available_time: "4 hours",
    mood: "tired but wants to do something fun",
    interests: ["food", "music", "walks"],
    constraints: ["vegetarian"],
    date: "2026-12-26",
  },
  clarifications: [],
};

async function timeRun(label: string, extra: Partial<AgentDeps>) {
  const counts: Counts = { nominatim: 0, photon: 0, weather: 0, aiTurns: 0 };
  const deps = { llm: promptFollowingModel(counts), fetchFn: fakeServices(counts), today: new Date("2026-12-20T04:00:00Z"), ...extra };
  const started = performance.now();
  let firstFind: number | undefined;
  for await (const event of runAgent(request, deps) as AsyncGenerator<AgentEvent>) {
    if (event.type === "tool_result" && event.ok && firstFind === undefined) firstFind = performance.now() - started;
    if (event.type === "tool_result" && event.name === "submit_plan") break;
  }
  const total = performance.now() - started;
  const seconds = (ms?: number) => (ms === undefined ? "-" : (ms / 1000).toFixed(1));
  console.log(
    `${label.padEnd(26)} plan written ${seconds(total)} s · first find ${seconds(firstFind)} s · AI turns ${counts.aiTurns} · Nominatim ${counts.nominatim} · Photon ${counts.photon} · weather ${counts.weather}`,
  );
  await sleep(1100);
}

async function main() {
  console.log(`Simulated latencies (ms): ${JSON.stringify(LATENCY_MS)}\n`);
  const cacheModule = await import("../src/lib/lookup-cache").catch(() => undefined);
  const cache = cacheModule?.createLookupCache();
  await timeRun("First plan", cache ? { cache } : {});
  await timeRun("Same request again", cache ? { cache } : {});
}

main();
